import "server-only"
import { ApiErrorCode } from "@/contracts/game/api/data"
import { gameMutationValidation } from "@/game/api/redis/scripts/mutationValidation"
import { GAME_SCRIPT_RESULT } from "@/game/api/redis/scripts/resultCodes"
import { levelOneClock } from "@/game/api/redis/scripts/levelOneClock"
import { levelOneValidation } from "@/game/api/redis/scripts/levelOneValidation"

export const levelOnePassScript = `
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

  local status, phaseStartedMs, expiryMs = levelOnePhaseState(levelOneKey)
  status, phaseStartedMs, expiryMs = normalizeLevelOneCountdown(gameKey, levelOneKey, status, phaseStartedMs, expiryMs)
  if not status then return { "${ApiErrorCode.INVALID_GAME_STATE}" } end
  if status == "level_complete" then
    return { "${ApiErrorCode.ROUND_EXPIRED}" }
  end
  if status ~= "level_in_progress" then return { "${ApiErrorCode.ROUND_INACTIVE}" } end
  local nowMs = levelOneNow()
  if nowMs >= expiryMs then
    redis.call("HSET", levelOneKey, "roundStatus", "level_complete", "completedAt", levelOneIso(nowMs))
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

  local teamKey = gameKey .. ":team:" .. teamId
  local teamRosterKey = teamKey .. ":players"
  local playerLevelKey = levelOneKey .. ":player:" .. playerId
  local activeKey = playerLevelKey .. ":active"
  local permutationKey = playerLevelKey .. ":permutation"
  local ownQueueKey = playerLevelKey .. ":queue"
  local ownAnsweredKey = playerLevelKey .. ":answered"
  local passedKey = levelOneKey .. ":team:" .. teamId .. ":passed"
  if not keyHasType(teamKey, "hash") or not keyHasType(teamRosterKey, "set")
    or not keyHasType(activeKey, "hash") or not keyHasType(permutationKey, "list")
    or not keyHasType(ownQueueKey, "list") or not keyHasType(ownAnsweredKey, "set")
    or not keyHasType(passedKey, "set")
    or not levelOneBooleanField(redis.call("HGET", levelOneKey, "passedAny:" .. teamId)) then
    return { "${ApiErrorCode.INVALID_GAME_STATE}" }
  end
  if redis.call("SCARD", teamRosterKey) ~= 2 then return { "${ApiErrorCode.TEAM_NOT_READY}" } end
  local roster = redis.call("SMEMBERS", teamRosterKey)
  local teammateId = nil
  for _, candidateId in ipairs(roster) do
    if candidateId ~= playerId then teammateId = candidateId break end
  end
  if not teammateId then return { "${ApiErrorCode.TEAM_NOT_READY}" } end
  if redis.call("SISMEMBER", teamRosterKey, playerId) ~= 1
    or redis.call("SISMEMBER", playersKey, teammateId) ~= 1 then
    return { "${ApiErrorCode.INVALID_GAME_STATE}" }
  end

  local teammatePlayerKey = gameKey .. ":player:" .. teammateId
  local teammateLevelKey = levelOneKey .. ":player:" .. teammateId
  local teammateActiveKey = teammateLevelKey .. ":active"
  local teammateQueueKey = teammateLevelKey .. ":queue"
  local teammateAnsweredKey = teammateLevelKey .. ":answered"
  if not keyHasType(teammatePlayerKey, "hash") or not keyHasType(teammateActiveKey, "hash")
    or not keyHasType(teammateQueueKey, "list") or not keyHasType(teammateAnsweredKey, "set")
    or redis.call("HGET", teammatePlayerKey, "team_id") ~= teamId then
    return { "${ApiErrorCode.INVALID_GAME_STATE}" }
  end
  if redis.call("EXISTS", activeKey) == 0 then return { "${ApiErrorCode.NO_ACTIVE_ITEM}" } end
  if not validLevelOneActiveSlot(activeKey) then
    return { "${ApiErrorCode.INVALID_GAME_STATE}" }
  end
  local lyricId = redis.call("HGET", activeKey, "id")
  if redis.call("SISMEMBER", passedKey, lyricId) == 1 then
    return { "${ApiErrorCode.ACTION_CONFLICT}" }
  end

  local teammateActiveId = redis.call("HGET", teammateActiveKey, "id")
  local teammateAnswered = redis.call("SISMEMBER", teammateAnsweredKey, lyricId) == 1
  local teammateQueued = false
  for _, queuedId in ipairs(redis.call("LRANGE", teammateQueueKey, 0, -1)) do
    if queuedId == lyricId then teammateQueued = true break end
  end
  local ownAnswered = redis.call("SISMEMBER", ownAnsweredKey, lyricId) == 1
  local ownPending = false
  for _, pendingId in ipairs(redis.call("LRANGE", ownQueueKey, 0, -1)) do
    if pendingId == lyricId then ownPending = true break end
  end
  if not ownPending then
    for _, pendingId in ipairs(redis.call("LRANGE", permutationKey, 0, -1)) do
      if pendingId == lyricId then ownPending = true break end
    end
  end

  redis.call("DEL", activeKey)
  redis.call("SADD", passedKey, lyricId)
  redis.call("HSET", levelOneKey, "passedAny:" .. teamId, "true")
  if not ownAnswered and not ownPending then redis.call("RPUSH", permutationKey, lyricId) end

  local droppedDuplicate = teammateActiveId == lyricId or teammateAnswered
  local queuedForPlayerId = nil
  if not droppedDuplicate and not teammateQueued then
    redis.call("RPUSH", teammateQueueKey, lyricId)
    queuedForPlayerId = teammateId
  end

  redis.call("HINCRBY", gameKey, "revision", 1)
  return { "${GAME_SCRIPT_RESULT.SUCCESS}", queuedForPlayerId or "", droppedDuplicate and "1" or "0" }
`
