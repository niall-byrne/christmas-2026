import "server-only"
import { ApiErrorCode } from "@/contracts/game/api/data"
import { gameMutationValidation } from "@/game/api/redis/scripts/mutationValidation"
import { GAME_SCRIPT_RESULT } from "@/game/api/redis/scripts/resultCodes"
import { levelOneClock } from "@/game/api/redis/scripts/levelOneClock"
import { levelOneValidation } from "@/game/api/redis/scripts/levelOneValidation"

export const levelOneDoneScript = `
  ${gameMutationValidation}
  ${levelOneClock}
  ${levelOneValidation}

  local gameKey = KEYS[1]
  local playerKey = KEYS[2]
  local playersKey = KEYS[3]
  local levelOneKey = KEYS[4]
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

  redis.call("HSET", gameKey, "level", "2")
  redis.call("HINCRBY", gameKey, "revision", 1)
  return { "${GAME_SCRIPT_RESULT.SUCCESS}", "2" }
`
