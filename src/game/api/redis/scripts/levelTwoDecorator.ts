import "server-only"
import { LEVEL_TWO_TUNING } from "@/contracts/game/api/data/levelTwo"
import { ApiErrorCode } from "@/contracts/game/api/data/error"
import { gameMutationValidation } from "@/game/api/redis/scripts/mutationValidation"
import { levelTwoClock } from "@/game/api/redis/scripts/levelTwoClock"
import { levelTwoValidation } from "@/game/api/redis/scripts/levelTwoValidation"
import { GAME_SCRIPT_RESULT } from "@/game/api/redis/scripts/resultCodes"

export const levelTwoDecoratorScript = `
  ${gameMutationValidation}
  ${levelTwoClock}
  ${levelTwoValidation}

  local gameKey = KEYS[1]
  local playerKey = KEYS[2]
  local playersKey = KEYS[3]
  local teamsKey = KEYS[4]
  local levelTwoKey = KEYS[5]
  local teamScoreKey = nil
  local playerId = ARGV[1]
  local action = ARGV[2]
  local kind = ARGV[3]
  local targetOrDropId = ARGV[4]
  local landedAtX = tonumber(ARGV[5])

  if redis.call("EXISTS", gameKey) == 0 then return { "${ApiErrorCode.GAME_NOT_FOUND}" } end
  if redis.call("HGET", gameKey, "level") ~= "2" then return { "${ApiErrorCode.ROUND_INACTIVE}" } end
  if not keyHasType(gameKey, "hash") or not revisionCanIncrement(gameKey)
    or not keyHasType(levelTwoKey, "hash") or redis.call("EXISTS", levelTwoKey) == 0
    or not keyHasType(playersKey, "set") or not keyHasType(teamsKey, "set") then
    return { "${ApiErrorCode.INVALID_GAME_STATE}" }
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
  local countdownWillPromote = status == "level_countdown"
    and levelTwoNow() >= endsMs
  local nowMs = levelTwoNow()
  if not countdownWillPromote and status == "level_in_progress" and nowMs >= endsMs then
    redis.call("HSET", levelTwoKey, "roundStatus", "level_complete", "completedAt", levelTwoIso(endsMs))
    redis.call("HINCRBY", gameKey, "revision", 1)
    return { "${GAME_SCRIPT_RESULT.SUCCESS}", "${ApiErrorCode.ROUND_EXPIRED}" }
  end
  if status == "level_complete" then return { "${ApiErrorCode.ROUND_EXPIRED}" } end
  if not countdownWillPromote and status ~= "level_in_progress" then
    return { "${ApiErrorCode.ROUND_INACTIVE}" }
  end

  if redis.call("EXISTS", playerKey) == 0
    or redis.call("SISMEMBER", playersKey, playerId) ~= 1
    or not keyHasType(playerKey, "hash") then
    return { "${ApiErrorCode.PLAYER_NOT_FOUND}" }
  end
  local teamId = redis.call("HGET", playerKey, "team_id")
  if not teamId or redis.call("SISMEMBER", teamsKey, teamId) ~= 1 then
    return { "${ApiErrorCode.PLAYER_NOT_ASSIGNED}" }
  end
  teamScoreKey = gameKey .. ":team:" .. teamId
  local teamPlayersKey = gameKey .. ":team:" .. teamId .. ":players"
  if redis.call("TYPE", teamPlayersKey).ok ~= "set"
    or redis.call("TYPE", teamScoreKey).ok ~= "hash"
    or not levelTwoValidInteger(redis.call("HGET", teamScoreKey, "score"), 0) then
    return { "${ApiErrorCode.INVALID_GAME_STATE}" }
  end
  if redis.call("SISMEMBER", teamPlayersKey, playerId) ~= 1 then
    return { "${ApiErrorCode.PLAYER_NOT_ASSIGNED}" }
  end
  local teamKey = levelTwoKey .. ":team:" .. teamId
  if redis.call("TYPE", teamKey).ok ~= "hash" or not levelTwoTeamValid(teamKey) then
    return { "${ApiErrorCode.INVALID_GAME_STATE}" }
  end
  if redis.call("HGET", teamKey, "decoratorPlayerId") ~= playerId then
    return { "${ApiErrorCode.FORBIDDEN_ACTION}" }
  end

  local nowIso = levelTwoIso(nowMs)
  local activeRaw = redis.call("HGET", teamKey, "activeDrops") or "[]"
  local ok, activeDrops = pcall(cjson.decode, activeRaw)
  if not ok or type(activeDrops) ~= "table" then
    return { "${ApiErrorCode.INVALID_GAME_STATE}" }
  end

  local function encodeArray(value)
    if #value == 0 then return "[]" end
    return cjson.encode(value)
  end

  if action ~= "drop" and action ~= "land" then
    return { "${ApiErrorCode.INVALID_REQUEST}" }
  end

  if action == "drop" then
    if kind ~= "standard" and kind ~= "expensive" then
      return { "${ApiErrorCode.INVALID_REQUEST}" }
    end
    if #activeDrops >= ${LEVEL_TWO_TUNING.maxConcurrentDrops} then
      return { "${ApiErrorCode.ACTION_CONFLICT}" }
    end
    local lastDropRaw = redis.call("HGET", teamKey, "lastDropAt")
    local lastDropMs = levelTwoDeadline(lastDropRaw)
    if lastDropMs and nowMs - lastDropMs < ${LEVEL_TWO_TUNING.dropCooldownMs} then
      return { "${ApiErrorCode.RATE_LIMITED}" }
    end

    local expensiveRemaining = tonumber(redis.call("HGET", teamKey, "remainingExpensiveOrnaments") or "0")
    if not expensiveRemaining then return { "${ApiErrorCode.INVALID_GAME_STATE}" } end
    if kind == "expensive" then
      if expensiveRemaining <= 0 then
        return { "${ApiErrorCode.ACTION_CONFLICT}" }
      end
      expensiveRemaining = expensiveRemaining - 1
    end
    if countdownWillPromote then
      status, startedMs, endsMs = normalizeLevelTwoCountdown(gameKey, levelTwoKey, status, startedMs, endsMs, false)
      if status == "level_complete" then
        return { "${GAME_SCRIPT_RESULT.SUCCESS}", "${ApiErrorCode.ROUND_EXPIRED}" }
      end
    end
    if kind == "expensive" then
      redis.call("HSET", teamKey, "remainingExpensiveOrnaments", tostring(expensiveRemaining))
    end

    local targetX = tonumber(targetOrDropId)
    if targetX == nil then targetX = ${LEVEL_TWO_TUNING.decoratorCenterX} end
    targetX = math.max(${LEVEL_TWO_TUNING.laneMinX}, math.min(${LEVEL_TWO_TUNING.laneMaxX}, targetX))
    local points = kind == "expensive" and ${LEVEL_TWO_TUNING.expensiveOrnamentPoints} or ${LEVEL_TWO_TUNING.standardOrnamentPoints}
    local currentRevision = tonumber(redis.call("HGET", gameKey, "revision") or "0") or 0
    local dropId = "l2:" .. tostring(currentRevision + 1) .. ":" .. teamId .. ":" .. tostring(nowMs)

    table.insert(activeDrops, {
      dropId = dropId,
      kind = kind,
      targetX = targetX,
      points = points,
      startedAt = nowIso
    })
    redis.call("HSET", teamKey,
      "lastDropAt", nowIso,
      "activeDrops", encodeArray(activeDrops))
    redis.call("HINCRBY", gameKey, "revision", 1)

    return {
      "${GAME_SCRIPT_RESULT.SUCCESS}", "drop",
      encodeArray(activeDrops),
      tostring(tonumber(redis.call("HGET", teamKey, "levelTwoPoints") or "0")),
      tostring(tonumber(redis.call("HGET", teamScoreKey, "score") or "0"))
    }
  elseif action == "land" then
    if not targetOrDropId or targetOrDropId == "" then
      return { "${ApiErrorCode.INVALID_REQUEST}" }
    end
    local foundIndex = nil
    local drop = nil
    for index, candidate in ipairs(activeDrops) do
      if candidate.dropId == targetOrDropId then
        foundIndex = index
        drop = candidate
        break
      end
    end
    if not foundIndex then
      return { "${ApiErrorCode.INVALID_REQUEST}" }
    end

    local hungRaw = redis.call("HGET", teamKey, "hungOrnaments") or "[]"
    local hungOk, hung = pcall(cjson.decode, hungRaw)
    if not hungOk or type(hung) ~= "table" then
      return { "${ApiErrorCode.INVALID_GAME_STATE}" }
    end
    if countdownWillPromote then
      status, startedMs, endsMs = normalizeLevelTwoCountdown(gameKey, levelTwoKey, status, startedMs, endsMs, false)
      if status == "level_complete" then
        return { "${GAME_SCRIPT_RESULT.SUCCESS}", "${ApiErrorCode.ROUND_EXPIRED}" }
      end
    end

    table.remove(activeDrops, foundIndex)
    local treePosition = tonumber(redis.call("HGET", teamKey, "treePositionX") or "0")
    local landed = math.abs(tonumber(drop.targetX) - treePosition) <= ${LEVEL_TWO_TUNING.hitToleranceX}
    local award = 0
    if landed then
      award = tonumber(drop.points) or 0
      local levelPoints = tonumber(redis.call("HGET", teamKey, "levelTwoPoints") or "0") + award
      local teamScore = tonumber(redis.call("HGET", teamScoreKey, "score") or "0") + award
      redis.call("HSET", teamKey, "levelTwoPoints", tostring(levelPoints))
      redis.call("HSET", teamScoreKey, "score", tostring(teamScore))

      table.insert(hung, {
        id = "hung:" .. tostring(nowMs) .. ":" .. drop.dropId,
        kind = drop.kind,
        offsetX = tonumber(drop.targetX),
        offsetY = 0,
        points = award,
        hungAt = nowIso
      })
      redis.call("HSET", teamKey,
        "activeDrops", encodeArray(activeDrops),
        "hungOrnaments", encodeArray(hung))
    else
      redis.call("HSET", teamKey, "activeDrops", encodeArray(activeDrops))
    end
    redis.call("HINCRBY", gameKey, "revision", 1)

    return {
      "${GAME_SCRIPT_RESULT.SUCCESS}", "land",
      encodeArray(activeDrops),
      landed and "1" or "0",
      tostring(award),
      tostring(tonumber(redis.call("HGET", teamKey, "levelTwoPoints") or "0")),
      tostring(tonumber(redis.call("HGET", teamScoreKey, "score") or "0"))
    }
  else
    return { "${ApiErrorCode.INVALID_REQUEST}" }
  end
`
