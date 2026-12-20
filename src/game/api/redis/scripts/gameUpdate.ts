import "server-only"
import { ApiErrorCode, GAME_COMPLETE_LEVEL } from "@/contracts/game/api/data"
import { gameMutationValidation } from "@/game/api/redis/scripts/mutationValidation"
import { playerRemovalPlan } from "@/game/api/redis/scripts/playerRemovalPlan"
import { completionExpiration } from "@/game/api/redis/scripts/completionExpiration"
import { levelOneClock } from "@/game/api/redis/scripts/levelOneClock"
import { levelOneValidation } from "@/game/api/redis/scripts/levelOneValidation"
import { levelTwoClock } from "@/game/api/redis/scripts/levelTwoClock"
import { levelTwoValidation } from "@/game/api/redis/scripts/levelTwoValidation"
import { GAME_SCRIPT_RESULT } from "@/game/api/redis/scripts/resultCodes"

export const gameUpdateScript = `
  ${gameMutationValidation}
  ${playerRemovalPlan}
  ${completionExpiration}
  ${levelOneClock}
  ${levelOneValidation}
  ${levelTwoClock}
  ${levelTwoValidation}

  local gameKey = KEYS[1]

  if redis.call("EXISTS", gameKey) == 0 then
    return { "${ApiErrorCode.GAME_NOT_FOUND}" }
  end

  local name = ARGV[1]
  local level = ARGV[2]
  local ttlSeconds = tonumber(ARGV[3])
  local teamKeyPrefix = ARGV[4]
  local teamPlayersSuffix = ARGV[5]

  local completedTeams = {}
  local completedPlayerIds = {}
  local pendingVoteKeys = {}
  if level == "${GAME_COMPLETE_LEVEL}" then
    local currentLevel = redis.call("HGET", gameKey, "level")
    if currentLevel ~= "2" then
      return { "${ApiErrorCode.ROUND_INACTIVE}" }
    end

    local levelOneKey = gameKey .. ":level:1"
    local levelTwoKey = gameKey .. ":level:2"
    if not keyHasType(levelOneKey, "hash") or not keyHasType(levelTwoKey, "hash") then
      return invalidGameState()
    end

    local levelOneStatus = levelOnePhaseState(levelOneKey)
    local levelTwoStatus = levelTwoPhaseState(levelTwoKey)
    if levelOneStatus ~= "level_complete" or levelTwoStatus ~= "level_complete" then
      return { "${ApiErrorCode.ROUND_INACTIVE}" }
    end

    for _, playerId in ipairs(redis.call("SMEMBERS", KEYS[6])) do
      local playerLevelKey = levelOneKey .. ":player:" .. playerId
      if not keyHasType(playerLevelKey .. ":active", "hash")
        or not keyHasType(playerLevelKey .. ":queue", "list")
        or not keyHasType(playerLevelKey .. ":answered", "set")
        or not keyHasType(playerLevelKey .. ":permutation", "list")
        or redis.call("HGET", levelTwoKey, "readiness:" .. playerId) ~= "false" then
        return invalidGameState()
      end
    end

    for _, teamId in ipairs(redis.call("SMEMBERS", KEYS[3])) do
      local levelOnePassedKey = levelOneKey .. ":team:" .. teamId .. ":passed"
      local levelTwoTeamKey = levelTwoKey .. ":team:" .. teamId
      if not keyHasType(levelOnePassedKey, "set")
        or not levelTwoTeamValid(levelTwoTeamKey) then
        return invalidGameState()
      end
    end

    if not keyHasType(KEYS[1], "hash")
      or not keyHasType(KEYS[3], "set")
      or not keyHasType(KEYS[6], "set")
      or not keyHasType(KEYS[7], "set")
      or not revisionCanIncrement(gameKey)
      or ttlSeconds == nil
      or ttlSeconds < 1
      or ttlSeconds ~= math.floor(ttlSeconds) then
      return invalidGameState()
    end

    local playerPlan = playerRemovalPlan(
      gameKey,
      KEYS[6],
      KEYS[7],
      nil,
      nil,
      nil,
      false
    )
    if playerPlan.err then
      return playerPlan
    end
    completedPlayerIds = playerPlan.playerIds

    local completedTeamIds = redis.call("SMEMBERS", KEYS[3])
    for _, teamId in ipairs(completedTeamIds) do
      local teamKey = teamKeyPrefix .. teamId
      local teamPlayersKey = teamKeyPrefix .. teamId .. teamPlayersSuffix
      if not keyHasType(teamKey, "hash")
        or not keyHasType(teamPlayersKey, "set")
        or redis.call("EXISTS", teamKey) == 0 then
        return invalidGameState()
      end
      local playerIds = redis.call("SMEMBERS", teamPlayersKey)
      for _, playerId in ipairs(playerIds) do
        if redis.call("SISMEMBER", KEYS[6], playerId) ~= 1 then
          return invalidGameState()
        end
      end
      table.insert(completedTeams, {
        teamId = teamId,
      })
    end
  elseif not keyHasType(gameKey, "hash") or not revisionCanIncrement(gameKey) then
    return invalidGameState()
  end

  local nameChanged = name ~= "" and redis.call("HGET", gameKey, "name") ~= name
  local levelChanged = level ~= "" and redis.call("HGET", gameKey, "level") ~= level
  if not nameChanged and not levelChanged then
    return { "${GAME_SCRIPT_RESULT.NO_OP}" }
  end

  if levelChanged and level ~= "0" then
    if not keyHasType(KEYS[6], "set") then
      return invalidGameState()
    end
    for _, playerId in ipairs(redis.call("SMEMBERS", KEYS[6])) do
      local voteKey = gameKey .. ":remove-vote:" .. playerId
      local approvalsKey = voteKey .. ":approvals"
      if not keyHasType(voteKey, "hash")
        or not keyHasType(approvalsKey, "set") then
        return invalidGameState()
      end
      local voteExists = redis.call("EXISTS", voteKey) == 1
      local approvalsExist = redis.call("EXISTS", approvalsKey) == 1
      if (voteExists and redis.call("HGET", voteKey, "target_player_id") ~= playerId)
        or (voteExists and redis.call("TTL", voteKey) < 0)
        or (voteExists and not approvalsExist)
        or (not voteExists and approvalsExist) then
        return invalidGameState()
      end
      table.insert(pendingVoteKeys, voteKey)
      table.insert(pendingVoteKeys, approvalsKey)
    end
  end

  if name ~= "" then
    redis.call("HSET", gameKey, "name", name)
  end

  if level ~= "" then
    redis.call("HSET", gameKey, "level", level)
  end

  local revision = redis.call("HINCRBY", gameKey, "revision", 1)

  for _, voteKey in ipairs(pendingVoteKeys) do
    redis.call("DEL", voteKey)
  end

  if level == "${GAME_COMPLETE_LEVEL}" then
    expireGameCompletion(
      gameKey,
      ttlSeconds,
      teamKeyPrefix,
      teamPlayersSuffix,
      KEYS[3],
      KEYS[6]
    )
  end

  return { "${GAME_SCRIPT_RESULT.SUCCESS}", revision }
`
