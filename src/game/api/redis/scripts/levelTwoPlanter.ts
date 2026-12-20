import "server-only"
import { LEVEL_TWO_TUNING } from "@/contracts/game/api/data/levelTwo"
import { ApiErrorCode } from "@/contracts/game/api/data/error"
import { gameMutationValidation } from "@/game/api/redis/scripts/mutationValidation"
import { levelTwoClock } from "@/game/api/redis/scripts/levelTwoClock"
import { levelTwoValidation } from "@/game/api/redis/scripts/levelTwoValidation"
import { GAME_SCRIPT_RESULT } from "@/game/api/redis/scripts/resultCodes"

export const levelTwoPlanterScript = `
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
  if redis.call("HGET", teamKey, "planterPlayerId") ~= playerId then
    return { "${ApiErrorCode.FORBIDDEN_ACTION}" }
  end

  local actionValid = action == "move_left" or action == "move_right" or action == "plant"
  if not actionValid then return { "${ApiErrorCode.INVALID_REQUEST}" } end

  local positionX = tonumber(redis.call("HGET", teamKey, "treePositionX"))
  if not positionX then return { "${ApiErrorCode.INVALID_GAME_STATE}" } end
  local currentTreeMode = redis.call("HGET", teamKey, "treeMode")
  local currentPlantReadyMs = levelTwoDeadline(redis.call("HGET", teamKey, "treePlantReadyAt"))
  local currentTackledUntilMs = levelTwoDeadline(redis.call("HGET", teamKey, "treeTackledUntil"))
  local currentLockExpired = (currentTreeMode == "planting" and currentPlantReadyMs and nowMs >= currentPlantReadyMs)
    or (currentTreeMode == "tackled" and currentTackledUntilMs and nowMs >= currentTackledUntilMs)
  if (action == "move_left" or action == "move_right")
    and not currentLockExpired
    and (currentTreeMode == "tackled" or currentTreeMode == "planting") then
    return { "${ApiErrorCode.ACTION_CONFLICT}" }
  end
  if action == "plant" and positionX <= ${LEVEL_TWO_TUNING.minPlantX} then
    return { "${ApiErrorCode.INVALID_REQUEST}" }
  end

  status, startedMs, endsMs = normalizeLevelTwoCountdown(gameKey, levelTwoKey, status, startedMs, endsMs, false)
  if statusBeforeCountdownNormalization == "level_countdown" and status == "level_complete" then
    return { "${GAME_SCRIPT_RESULT.SUCCESS}", "${ApiErrorCode.ROUND_EXPIRED}" }
  end
  local nowIso = levelTwoIso(nowMs)
  local treeMode = redis.call("HGET", teamKey, "treeMode")
  local plantReadyRaw = redis.call("HGET", teamKey, "treePlantReadyAt")
  local tackledRaw = redis.call("HGET", teamKey, "treeTackledUntil")

  if treeMode == "tackled" and tackledRaw and tackledRaw ~= "" then
    local tackledMs = levelTwoDeadline(tackledRaw)
    if tackledMs and nowMs >= tackledMs then
      treeMode = "idle"
      redis.call("HSET", teamKey,
        "treeMode", "idle",
        "treeTackledUntil", "",
        "treeLastUpdatedAt", tackledRaw)
    end
  end
  if treeMode == "planting" and plantReadyRaw and plantReadyRaw ~= "" then
    local readyMs = levelTwoDeadline(plantReadyRaw)
    if readyMs and nowMs >= readyMs then
      treeMode = "planted"
      redis.call("HSET", teamKey,
        "treeMode", "planted",
        "treePlantReadyAt", "",
        "treeStationarySince", plantReadyRaw,
        "treeLastUpdatedAt", plantReadyRaw)
    end
  end

  local lastUpdatedRaw = redis.call("HGET", teamKey, "treeLastUpdatedAt")
  local lastUpdatedMs = levelTwoDeadline(lastUpdatedRaw)
  local elapsedMs = lastUpdatedMs and math.max(0, nowMs - lastUpdatedMs) or 0
  local dt = elapsedMs / 1000
  local oldTreePosition = positionX

  if action == "move_left" or action == "move_right" then
    if treeMode == "tackled" or treeMode == "planting" then
      return { "${ApiErrorCode.ACTION_CONFLICT}" }
    end
    if action == "move_left" then
      positionX = math.max(${LEVEL_TWO_TUNING.laneMinX}, positionX - ${LEVEL_TWO_TUNING.moveSpeedPerSec})
      treeMode = "moving_left"
    elseif action == "move_right" then
      positionX = math.min(${LEVEL_TWO_TUNING.laneMaxX}, positionX + ${LEVEL_TWO_TUNING.moveSpeedPerSec})
      treeMode = "moving_right"
    end
    if math.abs(positionX - oldTreePosition) > 0.001 then
      redis.call("HSET", teamKey,
        "treePositionX", tostring(positionX),
        "treeMode", treeMode,
        "treeStationarySince", "",
        "treeLastMovedAt", nowIso,
        "treeLastUpdatedAt", nowIso)
    else
      redis.call("HSET", teamKey,
        "treePositionX", tostring(positionX),
        "treeMode", treeMode,
        "treeLastUpdatedAt", nowIso)
    end
  elseif action == "plant" then
    if treeMode == "planting" then
      local finalTree = cjson.encode({
        positionX = tonumber(redis.call("HGET", teamKey, "treePositionX") or "0"),
        mode = "planting",
        plantReadyAt = levelTwoNullable(redis.call("HGET", teamKey, "treePlantReadyAt")),
        stationarySince = levelTwoNullable(redis.call("HGET", teamKey, "treeStationarySince")),
        tackledUntil = levelTwoNullable(redis.call("HGET", teamKey, "treeTackledUntil")),
        lastMovedAt = levelTwoNullable(redis.call("HGET", teamKey, "treeLastMovedAt")),
        lastUpdatedAt = levelTwoNullable(redis.call("HGET", teamKey, "treeLastUpdatedAt"))
      })
      local finalDog = cjson.encode({
        status = redis.call("HGET", teamKey, "dogStatus") or "hidden",
        positionX = tonumber(redis.call("HGET", teamKey, "dogPositionX") or "100"),
        spawnedAt = levelTwoNullable(redis.call("HGET", teamKey, "dogSpawnedAt")),
        lastUpdatedAt = levelTwoNullable(redis.call("HGET", teamKey, "dogLastUpdatedAt"))
      })
      local hung = redis.call("HGET", teamKey, "hungOrnaments") or "[]"
      local drops = redis.call("HGET", teamKey, "activeDrops") or "[]"
      local expensive = redis.call("HGET", teamKey, "remainingExpensiveOrnaments") or "4"
      local levelPoints = redis.call("HGET", teamKey, "levelTwoPoints") or "0"
      local dogPosition = redis.call("HGET", teamKey, "dogPositionX") or "100"
      return {
        "${GAME_SCRIPT_RESULT.SUCCESS}", "plant",
        tostring(positionX), tostring(dogPosition),
        finalTree, finalDog, levelPoints, hung, drops, expensive
      }
    end
    if treeMode == "tackled" or treeMode == "planted" then
      return { "${ApiErrorCode.ACTION_CONFLICT}" }
    end
    if positionX <= ${LEVEL_TWO_TUNING.minPlantX} then
      return { "${ApiErrorCode.INVALID_REQUEST}" }
    end
    treeMode = "planting"
    local readyIso = levelTwoIso(nowMs + ${LEVEL_TWO_TUNING.plantDurationMs})
    redis.call("HSET", teamKey,
      "treePositionX", tostring(positionX),
      "treeMode", "planting",
      "treePlantReadyAt", readyIso,
      "treeStationarySince", "",
      "treeLastUpdatedAt", nowIso)
  else
    return { "${ApiErrorCode.INVALID_REQUEST}" }
  end

  levelTwoAdvanceDog(gameKey, teamKey, teamScoreKey, playerId, nowMs, oldTreePosition, positionX)

  redis.call("HINCRBY", gameKey, "revision", 1)

  local finalTree = cjson.encode({
    positionX = tonumber(redis.call("HGET", teamKey, "treePositionX") or "100"),
    mode = redis.call("HGET", teamKey, "treeMode") or "idle",
    plantReadyAt = levelTwoNullable(redis.call("HGET", teamKey, "treePlantReadyAt")),
    stationarySince = levelTwoNullable(redis.call("HGET", teamKey, "treeStationarySince")),
    tackledUntil = levelTwoNullable(redis.call("HGET", teamKey, "treeTackledUntil")),
    lastMovedAt = levelTwoNullable(redis.call("HGET", teamKey, "treeLastMovedAt")),
    lastUpdatedAt = levelTwoNullable(redis.call("HGET", teamKey, "treeLastUpdatedAt"))
  })
  local finalDog = cjson.encode({
    status = redis.call("HGET", teamKey, "dogStatus") or "hidden",
    positionX = tonumber(redis.call("HGET", teamKey, "dogPositionX") or "100"),
    spawnedAt = levelTwoNullable(redis.call("HGET", teamKey, "dogSpawnedAt")),
    lastUpdatedAt = levelTwoNullable(redis.call("HGET", teamKey, "dogLastUpdatedAt"))
  })

  local levelPoints = tonumber(redis.call("HGET", teamKey, "levelTwoPoints") or "100")
  local hung = redis.call("HGET", teamKey, "hungOrnaments") or "[]"
  local drops = redis.call("HGET", teamKey, "activeDrops") or "[]"
  local expensive = tonumber(redis.call("HGET", teamKey, "remainingExpensiveOrnaments") or "100")

  return {
    "${GAME_SCRIPT_RESULT.SUCCESS}", action,
    tostring(tonumber(redis.call("HGET", teamKey, "treePositionX") or "100")),
    tostring(tonumber(redis.call("HGET", teamKey, "dogPositionX") or "100")),
    finalTree, finalDog,
    tostring(levelPoints), hung, drops, tostring(expensive)
  }
`
