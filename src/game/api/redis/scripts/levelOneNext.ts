import "server-only"
import { ApiErrorCode } from "@/contracts/game/api/data"
import { gameMutationValidation } from "@/game/api/redis/scripts/mutationValidation"
import { GAME_SCRIPT_RESULT } from "@/game/api/redis/scripts/resultCodes"
import { levelOneClock } from "@/game/api/redis/scripts/levelOneClock"
import { levelOneValidation } from "@/game/api/redis/scripts/levelOneValidation"

export const levelOneNextScript = `
  ${gameMutationValidation}
  ${levelOneClock}
  ${levelOneValidation}

  local gameKey = KEYS[1]
  local playerKey = KEYS[2]
  local playersKey = KEYS[3]
  local teamsKey = KEYS[4]
  local levelOneKey = KEYS[5]
  local playerId = ARGV[1]

  if redis.call("EXISTS", gameKey) == 0 then return { "${ApiErrorCode.GAME_NOT_FOUND}" } end
  if redis.call("HGET", gameKey, "level") ~= "1" then return { "${ApiErrorCode.ROUND_INACTIVE}" } end
  if not keyHasType(gameKey, "hash") or not revisionCanIncrement(gameKey)
    or not keyHasType(playersKey, "set") or not keyHasType(teamsKey, "set")
    or not keyHasType(levelOneKey, "hash") or redis.call("EXISTS", levelOneKey) == 0 then
    return { "${ApiErrorCode.INVALID_GAME_STATE}" }
  end

  local status, startedMs, expiryMs = levelOnePhaseState(levelOneKey)
  status, startedMs, expiryMs = normalizeLevelOneCountdown(gameKey, levelOneKey, status, startedMs, expiryMs)
  if not status or not startedMs then
    if status == "level_instructions" then return { "${ApiErrorCode.ROUND_INACTIVE}" } end
    return { "${ApiErrorCode.INVALID_GAME_STATE}" }
  end
  if status == "level_complete" then
    return { "${ApiErrorCode.ROUND_EXPIRED}" }
  end
  if status ~= "level_in_progress" then return { "${ApiErrorCode.ROUND_INACTIVE}" } end
  local nowMs = levelOneNow()
  local nowIso = levelOneIso(nowMs)
  if nowMs >= expiryMs then
    redis.call("HSET", levelOneKey, "roundStatus", "level_complete", "completedAt", nowIso)
    redis.call("HINCRBY", gameKey, "revision", 1)
    return { "${GAME_SCRIPT_RESULT.SUCCESS}", "ROUND_EXPIRED" }
  end

  if not keyHasType(playerKey, "hash") or redis.call("EXISTS", playerKey) == 0
    or redis.call("SISMEMBER", playersKey, playerId) ~= 1 then
    return { "${ApiErrorCode.PLAYER_NOT_FOUND}" }
  end
  local teamId = redis.call("HGET", playerKey, "team_id")
  if not teamId or redis.call("SISMEMBER", teamsKey, teamId) ~= 1 then
    return { "${ApiErrorCode.TEAM_NOT_READY}" }
  end

  local playerLevelKey = levelOneKey .. ":player:" .. playerId
  local activeKey = playerLevelKey .. ":active"
  local queueKey = playerLevelKey .. ":queue"
  local permutationKey = playerLevelKey .. ":permutation"
  local answeredKey = playerLevelKey .. ":answered"
  if not keyHasType(activeKey, "hash") or not keyHasType(queueKey, "list")
    or not keyHasType(permutationKey, "list") or not keyHasType(answeredKey, "set") then
    return { "${ApiErrorCode.INVALID_GAME_STATE}" }
  end
  if redis.call("EXISTS", activeKey) == 1 then
    if not validLevelOneActiveSlot(activeKey) then
      return { "${ApiErrorCode.INVALID_GAME_STATE}" }
    end
    return {
      "${GAME_SCRIPT_RESULT.SUCCESS}",
      redis.call("HGET", activeKey, "id"),
      redis.call("HGET", activeKey, "title"),
      redis.call("HGET", activeKey, "prompt"),
      redis.call("HGET", activeKey, "drawnAt")
    }
  end

  local catalogue = {}
  for index = 2, #ARGV, 3 do
    if not ARGV[index] or ARGV[index] == "" or not ARGV[index + 1] or ARGV[index + 1] == ""
      or not ARGV[index + 2] or ARGV[index + 2] == "" or catalogue[ARGV[index]] then
      return { "${ApiErrorCode.INVALID_GAME_STATE}" }
    end
    catalogue[ARGV[index]] = { title = ARGV[index + 1], prompt = ARGV[index + 2] }
  end

  local queue = redis.call("LRANGE", queueKey, 0, -1)
  local permutation = redis.call("LRANGE", permutationKey, 0, -1)
  local lyricId = nil
  local queueCut = #queue
  for index, candidate in ipairs(queue) do
    if redis.call("SISMEMBER", answeredKey, candidate) ~= 1 then
      lyricId = candidate
      queueCut = index
      break
    end
  end
  local permutationCut = 0
  if not lyricId then
    for index, candidate in ipairs(permutation) do
      if redis.call("SISMEMBER", answeredKey, candidate) ~= 1 then
        lyricId = candidate
        permutationCut = index
        break
      end
    end
  end
  if not lyricId or not catalogue[lyricId] then
    return { "${ApiErrorCode.NO_ACTIVE_ITEM}" }
  end

  if permutationCut == 0 then
    redis.call("LTRIM", queueKey, queueCut, -1)
  else
    redis.call("DEL", queueKey)
    redis.call("LTRIM", permutationKey, permutationCut, -1)
  end
  redis.call("HSET", activeKey,
    "id", lyricId,
    "title", catalogue[lyricId].title,
    "prompt", catalogue[lyricId].prompt,
    "drawnAt", nowIso,
    "drawnAtMs", tostring(nowMs))
  redis.call("HINCRBY", gameKey, "revision", 1)
  return { "${GAME_SCRIPT_RESULT.SUCCESS}", lyricId, catalogue[lyricId].title, catalogue[lyricId].prompt, nowIso }
`
