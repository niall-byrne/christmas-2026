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
  local suppliedPosition = tonumber(ARGV[3])
  local suppliedDogPosition = tonumber(ARGV[4])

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

  local actionValid = action == "move_left" or action == "move_right"
    or action == "sync_position" or action == "plant"
  if not actionValid then return { "${ApiErrorCode.INVALID_REQUEST}" } end

  local positionX = tonumber(redis.call("HGET", teamKey, "treePositionX"))
  if not positionX then return { "${ApiErrorCode.INVALID_GAME_STATE}" } end
  local currentTreeMode = redis.call("HGET", teamKey, "treeMode")
  local currentPlantReadyMs = levelTwoDeadline(redis.call("HGET", teamKey, "treePlantReadyAt"))
  local currentTackledUntilMs = levelTwoDeadline(redis.call("HGET", teamKey, "treeTackledUntil"))
  local currentLockExpired = (currentTreeMode == "planting" and currentPlantReadyMs and nowMs >= currentPlantReadyMs)
    or (currentTreeMode == "tackled" and currentTackledUntilMs and nowMs >= currentTackledUntilMs)
  if (action == "move_left" or action == "move_right" or action == "sync_position")
    and not currentLockExpired
    and (currentTreeMode == "tackled" or currentTreeMode == "planting") then
    return { "${ApiErrorCode.ACTION_CONFLICT}" }
  end
  if action == "plant" and not currentLockExpired
    and (currentTreeMode == "tackled" or currentTreeMode == "planting") then
    return { "${ApiErrorCode.ACTION_CONFLICT}" }
  end
  if action == "plant" then
    local prospectivePlantPosition = suppliedPosition ~= nil and suppliedPosition or positionX
    if suppliedPosition ~= nil then
      local prospectiveLastUpdatedRaw = redis.call("HGET", teamKey, "treeLastUpdatedAt")
      if currentLockExpired and currentTreeMode == "planting" then
        prospectiveLastUpdatedRaw = redis.call("HGET", teamKey, "treePlantReadyAt")
      elseif currentLockExpired and currentTreeMode == "tackled" then
        prospectiveLastUpdatedRaw = redis.call("HGET", teamKey, "treeTackledUntil")
      end
      local prospectiveGrace = tonumber(redis.call("HGET", teamKey, "treeSyncGraceRemaining"))
      if countdownWillPromote then
        if not currentLockExpired then
          prospectiveLastUpdatedRaw = levelTwoIso(endsMs)
        end
        prospectiveGrace = ${LEVEL_TWO_TUNING.positionGracePxOrLanePct}
      end
      local prospectiveLastUpdatedMs = levelTwoDeadline(prospectiveLastUpdatedRaw)
      local prospectiveElapsedMs = prospectiveLastUpdatedMs
        and math.max(0, nowMs - prospectiveLastUpdatedMs) or 0
      if prospectiveLastUpdatedMs and prospectiveElapsedMs < ${LEVEL_TWO_TUNING.minPositionSyncIntervalMs} then
        prospectivePlantPosition = positionX
      else
        prospectivePlantPosition = math.max(${LEVEL_TWO_TUNING.laneMinX}, math.min(${LEVEL_TWO_TUNING.laneMaxX}, suppliedPosition))
        local prospectiveDifference = prospectivePlantPosition - positionX
        local prospectiveBaseMaxDelta = ${LEVEL_TWO_TUNING.moveSpeedPerSec} * prospectiveElapsedMs / 1000
        local prospectiveMaxDelta = prospectiveBaseMaxDelta + prospectiveGrace
        if math.abs(prospectiveDifference) > prospectiveMaxDelta then
          if prospectiveDifference > 0 then
            prospectivePlantPosition = positionX + prospectiveMaxDelta
          else
            prospectivePlantPosition = positionX - prospectiveMaxDelta
          end
        end
        prospectivePlantPosition = math.max(${LEVEL_TWO_TUNING.laneMinX}, math.min(${LEVEL_TWO_TUNING.laneMaxX}, prospectivePlantPosition))
      end
    end
    if prospectivePlantPosition <= ${LEVEL_TWO_TUNING.minPlantX} then
      return { "${ApiErrorCode.INVALID_REQUEST}" }
    end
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
  local clientPositionSupplied = suppliedPosition ~= nil
  local elapsedMs = lastUpdatedMs and math.max(0, nowMs - lastUpdatedMs) or 0
  local dt = elapsedMs / 1000
  local baseMaxDelta = ${LEVEL_TWO_TUNING.moveSpeedPerSec} * dt
  local syncGraceRemaining = tonumber(redis.call("HGET", teamKey, "treeSyncGraceRemaining") or "${LEVEL_TWO_TUNING.positionGracePxOrLanePct}")
  local maxDelta = baseMaxDelta + syncGraceRemaining
  local positionSyncAllowed = not lastUpdatedMs
    or elapsedMs >= ${LEVEL_TWO_TUNING.minPositionSyncIntervalMs}

  if suppliedPosition ~= nil then
    if not positionSyncAllowed then suppliedPosition = positionX end
    if suppliedPosition < ${LEVEL_TWO_TUNING.laneMinX} or suppliedPosition > ${LEVEL_TWO_TUNING.laneMaxX} then
      suppliedPosition = math.max(${LEVEL_TWO_TUNING.laneMinX}, math.min(${LEVEL_TWO_TUNING.laneMaxX}, suppliedPosition))
    end
    local difference = suppliedPosition - positionX
    if action == "move_left" and difference > 0 then suppliedPosition = positionX end
    if action == "move_right" and difference < 0 then suppliedPosition = positionX end
    difference = suppliedPosition - positionX
    local absoluteDifference = math.abs(difference)
    local graceUsed = math.max(0, absoluteDifference - baseMaxDelta)
    syncGraceRemaining = math.max(0, syncGraceRemaining - graceUsed)
    redis.call("HSET", teamKey, "treeSyncGraceRemaining", tostring(syncGraceRemaining))
    if absoluteDifference > maxDelta then
      if difference > 0 then suppliedPosition = positionX + maxDelta else suppliedPosition = positionX - maxDelta end
      if suppliedPosition < ${LEVEL_TWO_TUNING.laneMinX} then suppliedPosition = ${LEVEL_TWO_TUNING.laneMinX} end
      if suppliedPosition > ${LEVEL_TWO_TUNING.laneMaxX} then suppliedPosition = ${LEVEL_TWO_TUNING.laneMaxX} end
    end
  end

  if action == "move_left" or action == "move_right" or action == "sync_position" then
    if treeMode == "tackled" or treeMode == "planting" then
      return { "${ApiErrorCode.ACTION_CONFLICT}" }
    end
    local oldPosition = positionX
    if suppliedPosition ~= nil then
      positionX = suppliedPosition
    elseif action == "move_left" then
      positionX = math.max(${LEVEL_TWO_TUNING.laneMinX}, positionX - ${LEVEL_TWO_TUNING.moveSpeedPerSec} * dt)
    elseif action == "move_right" then
      positionX = math.min(${LEVEL_TWO_TUNING.laneMaxX}, positionX + ${LEVEL_TWO_TUNING.moveSpeedPerSec} * dt)
    end
    if action == "move_left" then
      treeMode = "moving_left"
    elseif action == "move_right" then
      treeMode = "moving_right"
    elseif treeMode ~= "planted" then
      treeMode = "idle"
    end
    if math.abs(positionX - oldPosition) > 0.001 then
      redis.call("HSET", teamKey, "treeStationarySince", "", "treeLastMovedAt", nowIso)
    end
    local nextLastUpdated = (clientPositionSupplied and not positionSyncAllowed)
      and lastUpdatedRaw or nowIso
    redis.call("HSET", teamKey,
      "treePositionX", tostring(positionX),
      "treeMode", treeMode,
      "treeLastUpdatedAt", nextLastUpdated)
  elseif action == "plant" then
    if treeMode == "tackled" or treeMode == "planting" then
      return { "${ApiErrorCode.ACTION_CONFLICT}" }
    end
    if suppliedPosition ~= nil then positionX = suppliedPosition end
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

  local dogStatus = redis.call("HGET", teamKey, "dogStatus")
  local dogPosition = tonumber(redis.call("HGET", teamKey, "dogPositionX") or "100")
  local dogLastRaw = redis.call("HGET", teamKey, "dogLastUpdatedAt")
  local dogLastMs = levelTwoDeadline(dogLastRaw)
  local dogElapsedMs = dogLastMs and math.max(0, nowMs - dogLastMs) or 0
  local dogDt = dogElapsedMs / 1000
  local dogSyncAllowed = not dogLastMs
    or dogElapsedMs >= ${LEVEL_TWO_TUNING.minPositionSyncIntervalMs}

  local dogPositionSupplied = suppliedDogPosition ~= nil
    and (dogStatus == "chasing" or dogStatus == "retreating")
  local nextDogLastUpdated = dogPositionSupplied and not dogSyncAllowed
    and dogLastRaw or nowIso
  if dogPositionSupplied then
    if not dogSyncAllowed then suppliedDogPosition = dogPosition end
    suppliedDogPosition = math.max(${LEVEL_TWO_TUNING.laneMinX}, math.min(${LEVEL_TWO_TUNING.laneMaxX}, suppliedDogPosition))
    local dogBaseMaxDelta = (dogStatus == "chasing" and ${LEVEL_TWO_TUNING.dogChaseSpeedPerSec} or ${LEVEL_TWO_TUNING.dogRetreatSpeedPerSec}) * dogDt
    local dogGraceRemaining = tonumber(redis.call("HGET", teamKey, "dogSyncGraceRemaining") or "${LEVEL_TWO_TUNING.positionGracePxOrLanePct}")
    local dogMaxDelta = dogBaseMaxDelta + dogGraceRemaining
    local difference = suppliedDogPosition - dogPosition
    if dogStatus == "chasing" and difference > 0 then suppliedDogPosition = dogPosition end
    if dogStatus == "retreating" and difference < 0 then suppliedDogPosition = dogPosition end
    difference = suppliedDogPosition - dogPosition
    local absoluteDifference = math.abs(difference)
    local graceUsed = math.max(0, absoluteDifference - dogBaseMaxDelta)
    dogGraceRemaining = math.max(0, dogGraceRemaining - graceUsed)
    redis.call("HSET", teamKey, "dogSyncGraceRemaining", tostring(dogGraceRemaining))
    if absoluteDifference > dogMaxDelta then
      if difference > 0 then suppliedDogPosition = dogPosition + dogMaxDelta else suppliedDogPosition = dogPosition - dogMaxDelta end
    end
    dogPosition = suppliedDogPosition
  end

  if dogStatus == "chasing" then
    if not dogPositionSupplied then
      dogPosition = math.max(${LEVEL_TWO_TUNING.decoratorCenterX}, dogPosition - ${LEVEL_TWO_TUNING.dogChaseSpeedPerSec} * dogDt)
    end
    if dogPosition <= ${LEVEL_TWO_TUNING.decoratorCenterX} then
      dogPosition = ${LEVEL_TWO_TUNING.decoratorCenterX}
      if math.abs(positionX - ${LEVEL_TWO_TUNING.decoratorCenterX}) <= ${LEVEL_TWO_TUNING.tackleDistanceTolerance} then
        local previousPoints = tonumber(redis.call("HGET", teamKey, "levelTwoPoints") or "0")
        redis.call("HSET", teamKey,
          "treeMode", "tackled",
          "treePositionX", "${LEVEL_TWO_TUNING.laneMinX}",
          "treeLastUpdatedAt", nowIso,
          "treeSyncGraceRemaining", "${LEVEL_TWO_TUNING.positionGracePxOrLanePct}",
          "treePlantReadyAt", "",
          "treeStationarySince", "",
          "treeTackledUntil", levelTwoIso(nowMs + ${LEVEL_TWO_TUNING.tacklePenaltyMs}),
          "hungOrnaments", "[]",
          "levelTwoPoints", "0",
          "dogStatus", "retreating",
          "dogPositionX", tostring(dogPosition),
          "dogLastUpdatedAt", nowIso,
          "dogSyncGraceRemaining", "${LEVEL_TWO_TUNING.positionGracePxOrLanePct}")
        local teamScore = redis.call("HGET", teamScoreKey, "score")
        teamScore = tonumber(teamScore or "0")
        local nextScore = math.max(0, teamScore - previousPoints)
        redis.call("HSET", teamScoreKey, "score", tostring(nextScore))
        dogStatus = "retreating"
        positionX = ${LEVEL_TWO_TUNING.laneMinX}
        treeMode = "tackled"
      else
        dogStatus = "retreating"
        redis.call("HSET", teamKey,
          "dogStatus", "retreating",
          "dogPositionX", tostring(dogPosition),
          "dogLastUpdatedAt", nextDogLastUpdated,
          "dogSyncGraceRemaining", "${LEVEL_TWO_TUNING.positionGracePxOrLanePct}")
      end
    else
      redis.call("HSET", teamKey, "dogPositionX", tostring(dogPosition), "dogLastUpdatedAt", nextDogLastUpdated)
    end
  elseif dogStatus == "retreating" then
    if not dogPositionSupplied then
      dogPosition = math.min(${LEVEL_TWO_TUNING.laneMaxX}, dogPosition + ${LEVEL_TWO_TUNING.dogRetreatSpeedPerSec} * dogDt)
    end
    if dogPosition >= ${LEVEL_TWO_TUNING.laneMaxX} then
      dogStatus = "hidden"
      redis.call("HSET", teamKey,
        "dogStatus", "hidden",
        "dogPositionX", "${LEVEL_TWO_TUNING.laneMaxX}",
        "dogSpawnedAt", "",
        "dogLastUpdatedAt", nowIso)
    else
      redis.call("HSET", teamKey, "dogPositionX", tostring(dogPosition), "dogLastUpdatedAt", nextDogLastUpdated)
    end
  elseif dogStatus == "hidden" then
    local plantedMode = redis.call("HGET", teamKey, "treeMode")
    local stationaryRaw = redis.call("HGET", teamKey, "treeStationarySince")
    local stationaryMs = levelTwoDeadline(stationaryRaw)
    if plantedMode == "planted" and stationaryMs then
      local stationaryElapsed = nowMs - stationaryMs
      if stationaryElapsed >= ${LEVEL_TWO_TUNING.stationaryThresholdMs} then
        local risk = ${LEVEL_TWO_TUNING.baseDogSpawnChance}
        local span = ${LEVEL_TWO_TUNING.highRiskStationaryMs} - ${LEVEL_TWO_TUNING.stationaryThresholdMs}
        if span > 0 then
          local ratio = math.max(0, math.min(1, (stationaryElapsed - ${LEVEL_TWO_TUNING.stationaryThresholdMs}) / span))
          risk = ${LEVEL_TWO_TUNING.baseDogSpawnChance} + (${LEVEL_TWO_TUNING.maxDogSpawnChance} - ${LEVEL_TWO_TUNING.baseDogSpawnChance}) * ratio
        end
        math.randomseed(nowMs + string.byte(playerId, 1) * 1000)
        if math.random() <= risk then
          dogStatus = "chasing"
          dogPosition = ${LEVEL_TWO_TUNING.laneMaxX}
          redis.call("HSET", teamKey,
            "dogStatus", "chasing",
            "dogPositionX", "${LEVEL_TWO_TUNING.laneMaxX}",
            "dogSpawnedAt", nowIso,
            "dogLastUpdatedAt", nowIso,
            "dogSyncGraceRemaining", "${LEVEL_TWO_TUNING.positionGracePxOrLanePct}")
        end
      end
    end
  end

  redis.call("HINCRBY", gameKey, "revision", 1)

  local finalTree = cjson.encode({
    positionX = tonumber(redis.call("HGET", teamKey, "treePositionX") or "0"),
    mode = redis.call("HGET", teamKey, "treeMode") or "idle",
    plantReadyAt = levelTwoNullable(redis.call("HGET", teamKey, "treePlantReadyAt")),
    stationarySince = levelTwoNullable(redis.call("HGET", teamKey, "treeStationarySince")),
    tackledUntil = levelTwoNullable(redis.call("HGET", teamKey, "treeTackledUntil")),
    lastMovedAt = levelTwoNullable(redis.call("HGET", teamKey, "treeLastMovedAt")),
    lastUpdatedAt = levelTwoNullable(redis.call("HGET", teamKey, "treeLastUpdatedAt"))
  })
  local finalDog = cjson.encode({
    status = redis.call("HGET", teamKey, "dogStatus") or "hidden",
    positionX = tonumber(redis.call("HGET", teamKey, "dogPositionX") or "0"),
    spawnedAt = levelTwoNullable(redis.call("HGET", teamKey, "dogSpawnedAt")),
    lastUpdatedAt = levelTwoNullable(redis.call("HGET", teamKey, "dogLastUpdatedAt"))
  })

  local levelPoints = tonumber(redis.call("HGET", teamKey, "levelTwoPoints") or "0")
  local hung = redis.call("HGET", teamKey, "hungOrnaments") or "[]"
  local drops = redis.call("HGET", teamKey, "activeDrops") or "[]"
  local expensive = tonumber(redis.call("HGET", teamKey, "remainingExpensiveOrnaments") or "0")

  return {
    "${GAME_SCRIPT_RESULT.SUCCESS}", action,
    tostring(tonumber(redis.call("HGET", teamKey, "treePositionX") or "0")),
    tostring(tonumber(redis.call("HGET", teamKey, "dogPositionX") or "0")),
    finalTree, finalDog,
    tostring(levelPoints), hung, drops, tostring(expensive)
  }
`
