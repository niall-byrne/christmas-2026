import "server-only"
import { ApiErrorCode } from "@/contracts/game/api/data"
import { gameMutationValidation } from "@/game/api/redis/scripts/mutationValidation"
import { GAME_SCRIPT_RESULT } from "@/game/api/redis/scripts/resultCodes"

export const teamCreateScript = `
  ${gameMutationValidation}

  local gameKey = KEYS[1]
  local gameMembersKey = KEYS[2]
  local teamNamesKey = KEYS[3]
  local teamColorsKey = KEYS[4]
  local teamKey = KEYS[5]
  local gamePlayersKey = KEYS[6]
  local playerKey = KEYS[7]
  local teamPlayersKey = KEYS[8]
  local playerId = ARGV[7]
  local expectedCurrentTeamId = ARGV[8]
  local expectedCurrentTeamNormalizedName = ARGV[9]

  if redis.call("EXISTS", gameKey) == 0 then
    return { "${ApiErrorCode.GAME_NOT_FOUND}" }
  end

  if redis.call("HGET", gameKey, "level") ~= "0" then
    return { "${ApiErrorCode.GAME_NOT_IN_LOBBY}" }
  end

  if not keyHasType(gameKey, "hash")
    or not keyHasType(gameMembersKey, "set")
    or not keyHasType(teamNamesKey, "set")
    or not keyHasType(teamColorsKey, "set")
    or not keyHasType(teamKey, "hash")
    or not keyHasType(gamePlayersKey, "set")
    or not keyHasType(playerKey, "hash")
    or not keyHasType(teamPlayersKey, "set")
    or not revisionCanIncrement(gameKey) then
    return invalidGameState()
  end

  local normalizedName = ARGV[1]
  local normalizedColour = ARGV[2]
  local teamId = ARGV[3]
  local teamName = ARGV[4]
  local teamColor = ARGV[5]
  local score = ARGV[6]

  if redis.call("EXISTS", playerKey) == 0
    or redis.call("SISMEMBER", gamePlayersKey, playerId) ~= 1 then
    return { "${ApiErrorCode.UNAUTHORIZED}" }
  end
  if redis.call("EXISTS", teamKey) == 1 then
    return invalidGameState()
  end

  if redis.call("SISMEMBER", teamNamesKey, normalizedName) == 1 then
    return { "${ApiErrorCode.TEAM_NAME_NOT_AVAILABLE}" }
  end

  if redis.call("SISMEMBER", teamColorsKey, normalizedColour) == 1 then
    return { "${ApiErrorCode.TEAM_COLOUR_NOT_AVAILABLE}" }
  end

  local currentTeamId = redis.call("HGET", playerKey, "team_id")
  local playerName = redis.call("HGET", playerKey, "name")
  local ready = redis.call("HGET", playerKey, "ready")
  if currentTeamId == "" or not playerName or not ready
    or (ready ~= "0" and ready ~= "1") then
    return invalidGameState()
  end

  local oldTeamKey = nil
  local oldTeamPlayersKey = nil
  local oldTeamNormalizedName = nil
  local oldTeamColor = nil
  local oldTeamIsEmptyAfterSwitch = false
  local playerMembershipCount = 0
  local teamIds = redis.call("SMEMBERS", gameMembersKey)
  if #teamIds > 6 then
    return invalidGameState()
  end

  for _, existingTeamId in ipairs(teamIds) do
    local existingTeamKey = gameKey .. ":team:" .. existingTeamId
    local existingTeamPlayersKey = existingTeamKey .. ":players"
    if not keyHasType(existingTeamKey, "hash")
      or redis.call("EXISTS", existingTeamKey) == 0
      or not keyHasType(existingTeamPlayersKey, "set") then
      return invalidGameState()
    end
    if redis.call("SISMEMBER", existingTeamPlayersKey, playerId) == 1 then
      playerMembershipCount = playerMembershipCount + 1
      if existingTeamId ~= currentTeamId then
        return invalidGameState()
      end
    end
    if existingTeamId == currentTeamId then
      oldTeamKey = existingTeamKey
      oldTeamPlayersKey = existingTeamPlayersKey
    end
  end

  if currentTeamId then
    if not oldTeamKey or not oldTeamPlayersKey
      or playerMembershipCount ~= 1 then
      return invalidGameState()
    end
    local oldTeamName = redis.call("HGET", oldTeamKey, "name")
    oldTeamColor = redis.call("HGET", oldTeamKey, "color")
    oldTeamNormalizedName = redis.call("HGET", oldTeamKey, "normalized_name")
      or (currentTeamId == expectedCurrentTeamId
        and expectedCurrentTeamNormalizedName or nil)
    if not oldTeamName or not oldTeamColor
      or redis.call("SCARD", oldTeamPlayersKey) > 2
      or redis.call("SISMEMBER", teamNamesKey,
        oldTeamNormalizedName or string.lower(string.gsub(oldTeamName, "%s+", " "))) ~= 1
      or redis.call("SISMEMBER", teamColorsKey, string.lower(oldTeamColor)) ~= 1 then
      return invalidGameState()
    end
    for _, oldPlayerId in ipairs(redis.call("SMEMBERS", oldTeamPlayersKey)) do
      local oldPlayerKey = gameKey .. ":player:" .. oldPlayerId
      if not keyHasType(oldPlayerKey, "hash")
        or redis.call("EXISTS", oldPlayerKey) == 0
        or redis.call("SISMEMBER", gamePlayersKey, oldPlayerId) ~= 1
        or redis.call("HGET", oldPlayerKey, "team_id") ~= currentTeamId then
        return invalidGameState()
      end
    end
    oldTeamIsEmptyAfterSwitch =
      redis.call("SCARD", oldTeamPlayersKey) == 1
  elseif playerMembershipCount ~= 0 then
    return invalidGameState()
  end

  if #teamIds >= 6 then
    return { "${ApiErrorCode.TEAMS_LIMIT_REACHED}" }
  end

  redis.call("HSET", teamKey,
    "name", teamName,
    "normalized_name", normalizedName,
    "color", teamColor,
    "score", score)
  redis.call("SADD", gameMembersKey, teamId)
  redis.call("SADD", teamNamesKey, normalizedName)
  redis.call("SADD", teamColorsKey, normalizedColour)
  redis.call("SADD", teamPlayersKey, playerId)
  if oldTeamKey and oldTeamPlayersKey then
    redis.call("SREM", oldTeamPlayersKey, playerId)
    if oldTeamIsEmptyAfterSwitch then
      redis.call("SREM", gameMembersKey, currentTeamId)
      redis.call("SREM", teamNamesKey, oldTeamNormalizedName)
      redis.call("SREM", teamColorsKey, string.lower(oldTeamColor))
      redis.call("DEL", oldTeamKey, oldTeamPlayersKey)
    end
  end
  redis.call("HSET", playerKey, "team_id", teamId, "ready", "0")
  redis.call("HINCRBY", gameKey, "revision", 1)

  return { "${GAME_SCRIPT_RESULT.SUCCESS}", teamId }
`
