import "server-only"
import { ApiErrorCode } from "@/contracts/game/api/data"
import { gameMutationValidation } from "@/game/api/redis/scripts/mutationValidation"
import { GAME_SCRIPT_RESULT } from "@/game/api/redis/scripts/resultCodes"
import { levelOneClock } from "@/game/api/redis/scripts/levelOneClock"
import { levelOneValidation } from "@/game/api/redis/scripts/levelOneValidation"
import { LEVEL_TWO_TUNING } from "@/contracts/game/api/data/levelTwo"

export const levelOneDoneScript = `
  ${gameMutationValidation}
  ${levelOneClock}
  ${levelOneValidation}

  local gameKey = KEYS[1]
  local playerKey = KEYS[2]
  local playersKey = KEYS[3]
  local levelOneKey = KEYS[4]
  local levelTwoKey = KEYS[5]
  local teamsKey = KEYS[6]
  local playerId = ARGV[1]

  if redis.call("EXISTS", gameKey) == 0 then return { "${ApiErrorCode.GAME_NOT_FOUND}" } end
  local level = redis.call("HGET", gameKey, "level")
  if level == "2" then return { "${GAME_SCRIPT_RESULT.NO_OP}", "2" } end
  if level ~= "1" then return { "${ApiErrorCode.ROUND_INACTIVE}" } end
  if not keyHasType(gameKey, "hash") or not revisionCanIncrement(gameKey)
    or redis.call("EXISTS", levelOneKey) == 0
    or not keyHasType(levelOneKey, "hash") then
    return { "${ApiErrorCode.INVALID_GAME_STATE}" }
  end
  if redis.call("EXISTS", playerKey) == 0 or redis.call("SISMEMBER", playersKey, playerId) ~= 1 then
    return { "${ApiErrorCode.PLAYER_NOT_FOUND}" }
  end
  local status = levelOnePhaseState(levelOneKey)
  if not status then return { "${ApiErrorCode.INVALID_GAME_STATE}" } end
  if status ~= "level_complete" then
    return { "${ApiErrorCode.ROUND_INACTIVE}" }
  end

  if not keyHasType(levelTwoKey, "hash") or not keyHasType(teamsKey, "set") then
    return { "${ApiErrorCode.INVALID_GAME_STATE}" }
  end
  if redis.call("EXISTS", levelTwoKey) == 1 then
    return { "${GAME_SCRIPT_RESULT.NO_OP}", "2" }
  end

  local doneKey = levelOneKey .. ":done"
  redis.call("SADD", doneKey, playerId)
  local acknowledged = redis.call("SCARD", doneKey)
  local claimed = redis.call("SCARD", playersKey)
  if acknowledged < claimed then
    redis.call("HINCRBY", gameKey, "revision", 1)
    return { "${GAME_SCRIPT_RESULT.SUCCESS}", "waiting" }
  end

  for _, teamId in ipairs(redis.call("SMEMBERS", teamsKey)) do
    local levelTwoTeamKey = levelTwoKey .. ":team:" .. teamId
    if redis.call("EXISTS", levelTwoTeamKey) == 1 then
      return { "${ApiErrorCode.INVALID_GAME_STATE}" }
    end
    local teamHashKey = gameKey .. ":team:" .. teamId
    local teamPlayersKey = teamHashKey .. ":players"
    if not keyHasType(teamHashKey, "hash")
      or redis.call("EXISTS", teamHashKey) == 0
      or not keyHasType(teamPlayersKey, "set")
      or redis.call("SCARD", teamPlayersKey) ~= 2 then
      return { "${ApiErrorCode.INVALID_GAME_STATE}" }
    end
  end

  local gameTtlMs = redis.call("PTTL", gameKey)

  redis.call("HSET", levelTwoKey,
    "roundStatus", "level_instructions",
    "roundStartedAt", "",
    "roundEndsAt", "",
    "completedAt", "")

  for _, registeredPlayerId in ipairs(redis.call("SMEMBERS", playersKey)) do
    redis.call("HSET", levelTwoKey,
      "readiness:" .. registeredPlayerId, "false")
  end

  for _, teamId in ipairs(redis.call("SMEMBERS", teamsKey)) do
    local teamKey = levelTwoKey .. ":team:" .. teamId
    redis.call("HSET", teamKey,
      "planterPlayerId", "",
      "decoratorPlayerId", "",
      "levelTwoPoints", "0",
      "remainingExpensiveOrnaments", "${LEVEL_TWO_TUNING.startingExpensiveOrnaments}",
      "lastDropAt", "",
      "treePositionX", "${LEVEL_TWO_TUNING.laneMinX}",
      "treeMode", "idle",
      "treePlantReadyAt", "",
      "treeStationarySince", "",
      "treeTackledUntil", "",
      "treeLastMovedAt", "",
      "treeLastUpdatedAt", "",
      "treeSyncGraceRemaining", "${LEVEL_TWO_TUNING.positionGracePxOrLanePct}",
      "dogStatus", "hidden",
      "dogPositionX", "${LEVEL_TWO_TUNING.laneMaxX}",
      "dogSpawnedAt", "",
      "dogLastUpdatedAt", "",
      "dogSyncGraceRemaining", "${LEVEL_TWO_TUNING.positionGracePxOrLanePct}",
      "hungOrnaments", "[]",
      "activeDrops", "[]")
  end

  if gameTtlMs > 0 then
    redis.call("PEXPIRE", levelTwoKey, gameTtlMs)
    redis.call("PEXPIRE", levelTwoKey .. ":ready", gameTtlMs)
    for _, teamId in ipairs(redis.call("SMEMBERS", teamsKey)) do
      redis.call("PEXPIRE", levelTwoKey .. ":team:" .. teamId, gameTtlMs)
    end
  end

  redis.call("HSET", gameKey, "level", "2")
  redis.call("HINCRBY", gameKey, "revision", 1)
  return { "${GAME_SCRIPT_RESULT.SUCCESS}", "2" }
`
