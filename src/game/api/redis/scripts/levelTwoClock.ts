import "server-only"
import { LEVEL_TWO_TUNING } from "@/contracts/game/api/data/levelTwo"

export const levelTwoClock = `
  local function levelTwoNow()
    local time = redis.call("TIME")
    return tonumber(time[1]) * 1000 + math.floor(tonumber(time[2]) / 1000)
  end

  local function levelTwoIso(ms)
    local seconds = math.floor(ms / 1000)
    local days = math.floor(seconds / 86400)
    local daySeconds = seconds - days * 86400
    local z = days + 719468
    local era = math.floor(z / 146097)
    local doe = z - era * 146097
    local yoe = math.floor((doe - math.floor(doe / 1460) + math.floor(doe / 36524) - math.floor(doe / 146096)) / 365)
    local year = yoe + era * 400
    local doy = doe - (365 * yoe + math.floor(yoe / 4) - math.floor(yoe / 100))
    local mp = math.floor((5 * doy + 2) / 153)
    local day = doy - math.floor((153 * mp + 2) / 5) + 1
    local month = mp + (mp < 10 and 3 or -9)
    year = year + (month <= 2 and 1 or 0)
    return string.format("%04d-%02d-%02dT%02d:%02d:%02d.%03dZ",
      year, month, day, math.floor(daySeconds / 3600),
      math.floor(daySeconds % 3600 / 60), daySeconds % 60, ms % 1000)
  end

  local function levelTwoDeadline(value)
    if not value then return nil end
    local y, m, d, h, min, s, ms = string.match(value,
      "^(%d%d%d%d)%-(%d%d)%-(%d%d)T(%d%d):(%d%d):(%d%d)%.(%d%d%d)Z$")
    if not y then return nil end
    y, m, d, h, min, s, ms = tonumber(y), tonumber(m), tonumber(d),
      tonumber(h), tonumber(min), tonumber(s), tonumber(ms)
    if m < 1 or m > 12 or d < 1 or d > 31 or h > 23 or min > 59 or s > 59 then return nil end
    local year = y - (m <= 2 and 1 or 0)
    local era = math.floor(year / 400)
    local yoe = year - era * 400
    local mp = m + (m > 2 and -3 or 9)
    local doy = math.floor((153 * mp + 2) / 5) + d - 1
    local doe = yoe * 365 + math.floor(yoe / 4) - math.floor(yoe / 100) + doy
    local result = ((era * 146097 + doe - 719468) * 86400 + h * 3600 + min * 60 + s) * 1000 + ms
    if levelTwoIso(result) ~= value then return nil end
    return result
  end

  local function levelTwoAdvanceDog(gameKey, teamKey, teamScoreKey, playerId, nowMs, oldTreePosition, newTreePosition)
    local nowIso = levelTwoIso(nowMs)
    local status = redis.call("HGET", teamKey, "dogStatus") or "hidden"
    local dogPosition = tonumber(redis.call("HGET", teamKey, "dogPositionX") or "100") or 100
    local lastRaw = redis.call("HGET", teamKey, "dogLastUpdatedAt")
    local lastMs = levelTwoDeadline(lastRaw)
    local elapsedMs = lastMs and math.max(0, nowMs - lastMs) or 0
    local changed = false

    if status == "chasing" then
      local oldDogPosition = dogPosition
      local nextDogPosition = math.max(${LEVEL_TWO_TUNING.dogChaseTargetX}, oldDogPosition - ${LEVEL_TWO_TUNING.dogChaseSpeedPerSec} * elapsedMs / 1000)

      local dogDelta = nextDogPosition - oldDogPosition
      local treeDelta = newTreePosition - oldTreePosition
      local baseDistance = oldDogPosition - oldTreePosition
      local relativeSpeed = dogDelta - treeDelta
      local closestT = 0
      if relativeSpeed ~= 0 then
        closestT = -baseDistance / relativeSpeed
        closestT = math.max(0, math.min(1, closestT))
      end
      local dogAtClosest = oldDogPosition + dogDelta * closestT
      local treeAtClosest = oldTreePosition + treeDelta * closestT
      local collided = math.abs(dogAtClosest - treeAtClosest) <= ${LEVEL_TWO_TUNING.tackleDistanceTolerance}

      if collided then
        local previousPoints = tonumber(redis.call("HGET", teamKey, "levelTwoPoints") or "0") or 0
        redis.call("HSET", teamKey,
          "treeMode", "tackled",
          "treePositionX", tostring(${LEVEL_TWO_TUNING.laneMinX}),
          "treeLastUpdatedAt", nowIso,
          "treeSyncGraceRemaining", tostring(${LEVEL_TWO_TUNING.positionGracePxOrLanePct}),
          "treePlantReadyAt", "",
          "treeStationarySince", "",
          "treeTackledUntil", levelTwoIso(nowMs + ${LEVEL_TWO_TUNING.tacklePenaltyMs}),
          "hungOrnaments", "[]",
          "levelTwoPoints", "0",
          "dogStatus", "retreating",
          "dogPositionX", tostring(nextDogPosition),
          "dogLastUpdatedAt", nowIso,
          "dogSyncGraceRemaining", tostring(${LEVEL_TWO_TUNING.positionGracePxOrLanePct}))
        local teamScore = tonumber(redis.call("HGET", teamScoreKey, "score") or "0") or 0
        redis.call("HSET", teamScoreKey, "score", tostring(math.max(0, teamScore - previousPoints)))
        changed = true
        return { touched = true, changed = true, collided = true, positionX = nextDogPosition, status = "retreating" }
      end

      if nextDogPosition <= ${LEVEL_TWO_TUNING.dogChaseTargetX} then
        dogPosition = ${LEVEL_TWO_TUNING.dogChaseTargetX}
        redis.call("HSET", teamKey,
          "dogStatus", "retreating",
          "dogPositionX", tostring(dogPosition),
          "dogLastUpdatedAt", nowIso,
          "dogSyncGraceRemaining", tostring(${LEVEL_TWO_TUNING.positionGracePxOrLanePct}))
        changed = true
      else
        dogPosition = nextDogPosition
        redis.call("HSET", teamKey,
          "dogPositionX", tostring(dogPosition),
          "dogLastUpdatedAt", nowIso)
        if oldDogPosition ~= dogPosition then changed = true end
      end
      local nextStatus = dogPosition <= ${LEVEL_TWO_TUNING.dogChaseTargetX} and "retreating" or "chasing"
      return { touched = true, changed = changed, collided = false, positionX = dogPosition, status = nextStatus }
    end

    if status == "retreating" then
      local oldDogPosition = dogPosition
      local nextDogPosition = math.min(${LEVEL_TWO_TUNING.laneMaxX}, oldDogPosition + ${LEVEL_TWO_TUNING.dogRetreatSpeedPerSec} * elapsedMs / 1000)
      if nextDogPosition >= ${LEVEL_TWO_TUNING.laneMaxX} then
        redis.call("HSET", teamKey,
          "dogStatus", "hidden",
          "dogPositionX", tostring(${LEVEL_TWO_TUNING.laneMaxX}),
          "dogSpawnedAt", "",
          "dogLastUpdatedAt", nowIso)
        changed = true
        return { touched = true, changed = true, collided = false, positionX = ${LEVEL_TWO_TUNING.laneMaxX}, status = "hidden" }
      end
      if oldDogPosition ~= nextDogPosition then
        redis.call("HSET", teamKey,
          "dogPositionX", tostring(nextDogPosition),
          "dogLastUpdatedAt", nowIso)
        changed = true
      end
      return { touched = true, changed = changed, collided = false, positionX = nextDogPosition, status = "retreating" }
    end

    if status == "hidden" then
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
          local shouldSpawn = stationaryElapsed >= ${LEVEL_TWO_TUNING.highRiskStationaryMs}
          if not shouldSpawn then
            math.randomseed(nowMs + (string.byte(playerId, 1) or 0) * 1000)
            shouldSpawn = math.random() <= risk
          end
          if shouldSpawn then
            redis.call("HSET", teamKey,
              "dogStatus", "chasing",
              "dogPositionX", tostring(${LEVEL_TWO_TUNING.laneMaxX}),
              "dogSpawnedAt", nowIso,
              "dogLastUpdatedAt", nowIso,
              "dogSyncGraceRemaining", tostring(${LEVEL_TWO_TUNING.positionGracePxOrLanePct}))
            changed = true
            return { touched = true, changed = true, collided = false, positionX = ${LEVEL_TWO_TUNING.laneMaxX}, status = "chasing" }
          end
        end
      end
    end

    return { touched = false, collided = false, positionX = dogPosition, status = status, changed = changed }
  end
`
