import "server-only"
import {
  ApiErrorCode,
  GAME_COMPLETE_LEVEL,
  GAME_COMPLETE_TTL_SECONDS,
} from "@/contracts/game/api/data"
import { gameMutationValidation } from "@/game/api/redis/scripts/mutationValidation"
import { levelTwoClock } from "@/game/api/redis/scripts/levelTwoClock"
import { levelTwoValidation } from "@/game/api/redis/scripts/levelTwoValidation"
import { levelOneClock } from "@/game/api/redis/scripts/levelOneClock"
import { levelOneValidation } from "@/game/api/redis/scripts/levelOneValidation"
import { completionExpiration } from "@/game/api/redis/scripts/completionExpiration"
import { GAME_SCRIPT_RESULT } from "@/game/api/redis/scripts/resultCodes"

export const levelTwoDoneScript = `
  ${gameMutationValidation}
  ${levelTwoClock}
  ${levelTwoValidation}
  ${levelOneClock}
  ${levelOneValidation}
  ${completionExpiration}

  local gameKey = KEYS[1]
  local playerKey = KEYS[12]
  local playersKey = KEYS[6]
  local levelTwoKey = KEYS[10]
  local teamsKey = KEYS[3]

  if redis.call("EXISTS", gameKey) == 0 then return { "${ApiErrorCode.GAME_NOT_FOUND}" } end
  local level = redis.call("HGET", gameKey, "level")
  if level == "${GAME_COMPLETE_LEVEL}" then return { "${GAME_SCRIPT_RESULT.NO_OP}", "${GAME_COMPLETE_LEVEL}" } end
  if level ~= "2" then return { "${ApiErrorCode.ROUND_INACTIVE}" } end
  if not keyHasType(gameKey, "hash") or not revisionCanIncrement(gameKey)
    or redis.call("EXISTS", levelTwoKey) == 0
    or not keyHasType(levelTwoKey, "hash")
    or not keyHasType(playersKey, "set") or not keyHasType(teamsKey, "set") then
    return { "${ApiErrorCode.INVALID_GAME_STATE}" }
  end

  if redis.call("EXISTS", playerKey) == 0
    or not keyHasType(playerKey, "hash")
    or redis.call("SISMEMBER", playersKey, ARGV[1]) ~= 1 then
    return { "${ApiErrorCode.PLAYER_NOT_FOUND}" }
  end

  local status, startedMs, endsMs = levelTwoPhaseState(levelTwoKey)
  if not status then return { "${ApiErrorCode.INVALID_GAME_STATE}" } end
  for _, teamId in ipairs(redis.call("SMEMBERS", teamsKey)) do
    local existingTeamKey = levelTwoKey .. ":team:" .. teamId
    if redis.call("TYPE", existingTeamKey).ok ~= "hash" or not levelTwoTeamValid(existingTeamKey) then
      return { "${ApiErrorCode.INVALID_GAME_STATE}" }
    end
  end
  local statusBeforeCountdownNormalization = status
  status, startedMs, endsMs = normalizeLevelTwoCountdown(gameKey, levelTwoKey, status, startedMs, endsMs, true)
  local nowMs = levelTwoNow()

  if statusBeforeCountdownNormalization == "level_countdown" and status == "level_complete" then
    return { "${GAME_SCRIPT_RESULT.SUCCESS}", "${ApiErrorCode.ROUND_EXPIRED}" }
  end
  if status == "level_in_progress" then
    if statusBeforeCountdownNormalization == "level_countdown" then
      return { "${GAME_SCRIPT_RESULT.SUCCESS}", "${ApiErrorCode.ROUND_INACTIVE}" }
    end
    if nowMs >= endsMs then
      redis.call("HSET", levelTwoKey,
        "roundStatus", "level_complete",
        "completedAt", levelTwoIso(endsMs))
      redis.call("HINCRBY", gameKey, "revision", 1)
      return { "${GAME_SCRIPT_RESULT.SUCCESS}", "ROUND_EXPIRED" }
    end
    return { "${ApiErrorCode.ROUND_INACTIVE}" }
  end

  if status ~= "level_complete" then
    return { "${ApiErrorCode.ROUND_INACTIVE}" }
  end

  local levelOneKey = gameKey .. ":level:1"
  if not keyHasType(levelOneKey, "hash") then
    return { "${ApiErrorCode.INVALID_GAME_STATE}" }
  end
  local levelOneStatus = levelOnePhaseState(levelOneKey)
  if levelOneStatus ~= "level_complete" then
    return { "${ApiErrorCode.ROUND_INACTIVE}" }
  end

  local doneKey = levelTwoKey .. ":done"
  redis.call("SADD", doneKey, ARGV[1])
  local gameTtlMs = redis.call("PTTL", gameKey)
  if gameTtlMs > 0 then redis.call("PEXPIRE", doneKey, gameTtlMs) end
  if redis.call("SCARD", doneKey) < redis.call("SCARD", playersKey) then
    redis.call("HINCRBY", gameKey, "revision", 1)
    return { "${GAME_SCRIPT_RESULT.SUCCESS}", "waiting" }
  end

  local teamKeyPrefix = ARGV[2]
  local teamPlayersSuffix = ARGV[3]
  redis.call("HSET", gameKey, "level", "${GAME_COMPLETE_LEVEL}")
  redis.call("HINCRBY", gameKey, "revision", 1)
  expireGameCompletion(
    gameKey,
    ${GAME_COMPLETE_TTL_SECONDS},
    teamKeyPrefix,
    teamPlayersSuffix,
    teamsKey,
    playersKey
  )
  return { "${GAME_SCRIPT_RESULT.SUCCESS}", "${GAME_COMPLETE_LEVEL}" }
`
