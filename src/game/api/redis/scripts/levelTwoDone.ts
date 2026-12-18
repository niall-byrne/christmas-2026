import "server-only"
import { ApiErrorCode } from "@/contracts/game/api/data/error"
import { gameMutationValidation } from "@/game/api/redis/scripts/mutationValidation"
import { levelTwoClock } from "@/game/api/redis/scripts/levelTwoClock"
import { levelTwoValidation } from "@/game/api/redis/scripts/levelTwoValidation"
import { GAME_SCRIPT_RESULT } from "@/game/api/redis/scripts/resultCodes"

export const levelTwoDoneScript = `
  ${gameMutationValidation}
  ${levelTwoClock}
  ${levelTwoValidation}

  local gameKey = KEYS[1]
  local playerKey = KEYS[2]
  local playersKey = KEYS[3]
  local levelTwoKey = KEYS[4]
  local teamsKey = KEYS[5]

  if redis.call("EXISTS", gameKey) == 0 then return { "${ApiErrorCode.GAME_NOT_FOUND}" } end
  local level = redis.call("HGET", gameKey, "level")
  if level == "3" then return { "${GAME_SCRIPT_RESULT.NO_OP}", "3" } end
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

  redis.call("HSET", gameKey, "level", "3")
  redis.call("HINCRBY", gameKey, "revision", 1)
  return { "${GAME_SCRIPT_RESULT.SUCCESS}", "3" }
`
