import "server-only"
import { ApiErrorCode } from "@/contracts/game/api/data"
import { gameMutationValidation } from "@/game/api/redis/scripts/mutationValidation"
import { GAME_SCRIPT_RESULT } from "@/game/api/redis/scripts/resultCodes"
import { levelOneClock } from "@/game/api/redis/scripts/levelOneClock"
import { levelOneValidation } from "@/game/api/redis/scripts/levelOneValidation"

export const levelOneReadyScript = `
  ${gameMutationValidation}
  ${levelOneClock}
  ${levelOneValidation}

  local gameKey = KEYS[1]
  local playerKey = KEYS[2]
  local playersKey = KEYS[3]
  local teamsKey = KEYS[4]
  local levelOneKey = KEYS[5]
  local readyKey = KEYS[6]
  local action = ARGV[1]
  local seed = tonumber(ARGV[2])

  if redis.call("EXISTS", gameKey) == 0 then
    return { "${ApiErrorCode.GAME_NOT_FOUND}" }
  end
  if redis.call("HGET", gameKey, "level") ~= "1" then
    return { "${ApiErrorCode.ROUND_INACTIVE}" }
  end
  if not keyHasType(gameKey, "hash") or not revisionCanIncrement(gameKey)
    or not keyHasType(levelOneKey, "hash") then
    return { "${ApiErrorCode.INVALID_GAME_STATE}" }
  end
  if redis.call("EXISTS", levelOneKey) == 0 then
    return { "${ApiErrorCode.INVALID_GAME_STATE}" }
  end

  if not keyHasType(playersKey, "set") or not keyHasType(teamsKey, "set")
    or not keyHasType(readyKey, "set") then
    return { "${ApiErrorCode.INVALID_GAME_STATE}" }
  end
  local roundStatus = levelOnePhaseState(levelOneKey)
  if not roundStatus then return { "${ApiErrorCode.INVALID_GAME_STATE}" } end
  if roundStatus ~= "level_instructions" then
    return { "${ApiErrorCode.ROUND_INACTIVE}" }
  end

  local playerId = string.match(playerKey, ":player:([^:]+)$")
  if not playerId or redis.call("EXISTS", playerKey) == 0
    or redis.call("SISMEMBER", playersKey, playerId) ~= 1
    or not keyHasType(playerKey, "hash") then
    return { "${ApiErrorCode.PLAYER_NOT_FOUND}" }
  end
  local teamId = redis.call("HGET", playerKey, "team_id")
  if not teamId or redis.call("SISMEMBER", teamsKey, teamId) ~= 1 then
    return { "${ApiErrorCode.PLAYER_NOT_ASSIGNED}" }
  end

  if action ~= "0" and action ~= "1" then
    return { "${ApiErrorCode.INVALID_GAME_STATE}" }
  end

  if action == "0" then
    if redis.call("SISMEMBER", readyKey, playerId) == 1 then
      redis.call("SREM", readyKey, playerId)
      redis.call("HINCRBY", gameKey, "revision", 1)
      return { "${GAME_SCRIPT_RESULT.SUCCESS}", "0", "level_instructions" }
    end
    return { "${GAME_SCRIPT_RESULT.NO_OP}", "0", "level_instructions" }
  end

  if redis.call("SISMEMBER", readyKey, playerId) ~= 1 then
    redis.call("SADD", readyKey, playerId)
  else
    if redis.call("SCARD", readyKey) < redis.call("SCARD", playersKey) then
      return { "${GAME_SCRIPT_RESULT.NO_OP}", "1", "level_instructions" }
    end
  end

  if redis.call("SCARD", readyKey) ~= redis.call("SCARD", playersKey) then
    redis.call("HINCRBY", gameKey, "revision", 1)
    return { "${GAME_SCRIPT_RESULT.SUCCESS}", "1", "level_instructions" }
  end

  local allRegisteredPlayersReady = true
  for _, registeredPlayerId in ipairs(redis.call("SMEMBERS", playersKey)) do
    if redis.call("SISMEMBER", readyKey, registeredPlayerId) ~= 1 then
      allRegisteredPlayersReady = false
      break
    end
  end
  if not allRegisteredPlayersReady then
    redis.call("HINCRBY", gameKey, "revision", 1)
    return { "${GAME_SCRIPT_RESULT.SUCCESS}", "1", "level_instructions" }
  end

  local lyricIds = {}
  for index = 3, #ARGV do
    if not ARGV[index] or ARGV[index] == "" then
      return { "${ApiErrorCode.INVALID_GAME_STATE}" }
    end
    local duplicate = false
    for _, existingId in ipairs(lyricIds) do
      if existingId == ARGV[index] then duplicate = true break end
    end
    if duplicate then return { "${ApiErrorCode.INVALID_GAME_STATE}" } end
    table.insert(lyricIds, ARGV[index])
  end
  if #lyricIds == 0 or not seed then
    return { "${ApiErrorCode.INVALID_GAME_STATE}" }
  end

  local playerIds = redis.call("SMEMBERS", playersKey)
  local teamIds = redis.call("SMEMBERS", teamsKey)
  for _, claimedPlayerId in ipairs(playerIds) do
    local claimedPlayerKey = gameKey .. ":player:" .. claimedPlayerId
    local playerLevelKey = levelOneKey .. ":player:" .. claimedPlayerId
    if not keyHasType(claimedPlayerKey, "hash") or not keyHasType(playerLevelKey .. ":active", "hash")
      or not keyHasType(playerLevelKey .. ":queue", "list")
      or not keyHasType(playerLevelKey .. ":answered", "set")
      or not keyHasType(playerLevelKey .. ":permutation", "list")
      or redis.call("EXISTS", claimedPlayerKey) == 0 then
      return { "${ApiErrorCode.INVALID_GAME_STATE}" }
    end
    local claimedTeamId = redis.call("HGET", claimedPlayerKey, "team_id")
    if not claimedTeamId or redis.call("SISMEMBER", teamsKey, claimedTeamId) ~= 1
      or redis.call("SISMEMBER", gameKey .. ":team:" .. claimedTeamId .. ":players", claimedPlayerId) ~= 1 then
      return { "${ApiErrorCode.INVALID_GAME_STATE}" }
    end
  end
  for _, claimedTeamId in ipairs(teamIds) do
    if not keyHasType(gameKey .. ":team:" .. claimedTeamId, "hash")
      or not keyHasType(gameKey .. ":team:" .. claimedTeamId .. ":players", "set")
      or not keyHasType(levelOneKey .. ":team:" .. claimedTeamId .. ":passed", "set") then
      return { "${ApiErrorCode.INVALID_GAME_STATE}" }
    end
  end

  local nowMs = levelOneNow()
  local nowIso = levelOneIso(nowMs)
  local endsIso = levelOneIso(nowMs + 120000)
  redis.call("DEL", readyKey)
  redis.call("HSET", levelOneKey,
    "roundStatus", "level_in_progress",
    "roundStartedAt", nowIso,
    "roundEndsAt", endsIso,
    "completedAt", "")

  for _, claimedPlayerId in ipairs(playerIds) do
    local playerSeed = seed or 1
    for index = 1, #claimedPlayerId do
      playerSeed = playerSeed + string.byte(claimedPlayerId, index) * index
    end
    math.randomseed(playerSeed)
    local permutation = {}
    for _, lyricId in ipairs(lyricIds) do
      table.insert(permutation, lyricId)
    end
    for index = #permutation, 2, -1 do
      local swapIndex = math.random(index)
      permutation[index], permutation[swapIndex] = permutation[swapIndex], permutation[index]
    end

    local playerLevelKey = levelOneKey .. ":player:" .. claimedPlayerId
    redis.call("DEL", playerLevelKey .. ":active",
      playerLevelKey .. ":queue",
      playerLevelKey .. ":answered",
      playerLevelKey .. ":permutation")
    for _, lyricId in ipairs(permutation) do
      redis.call("RPUSH", playerLevelKey .. ":permutation", lyricId)
    end
  end

  local teamIds = redis.call("SMEMBERS", teamsKey)
  for _, claimedTeamId in ipairs(teamIds) do
    redis.call("DEL", levelOneKey .. ":team:" .. claimedTeamId .. ":passed")
    redis.call("HSET", levelOneKey,
      "passedAny:" .. claimedTeamId, "false",
      "completionBonus:" .. claimedTeamId, "false")
  end

  redis.call("HINCRBY", gameKey, "revision", 1)
  return { "${GAME_SCRIPT_RESULT.SUCCESS}", "1", "level_in_progress", nowIso, endsIso }
`
