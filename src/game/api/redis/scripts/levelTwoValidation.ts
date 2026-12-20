import "server-only"
import { LEVEL_TWO_TUNING } from "@/contracts/game/api/data/levelTwo"

export const levelTwoValidation = `
  local levelTwoDurationMs = ${LEVEL_TWO_TUNING.roundDurationMs}
  local levelTwoLaneMin = ${LEVEL_TWO_TUNING.laneMinX}
  local levelTwoLaneMax = ${LEVEL_TWO_TUNING.laneMaxX}

  local function levelTwoPhaseState(levelTwoKey)
    local status = redis.call("HGET", levelTwoKey, "roundStatus")
    local startedRaw = redis.call("HGET", levelTwoKey, "roundStartedAt")
    local endsRaw = redis.call("HGET", levelTwoKey, "roundEndsAt")
    local completedRaw = redis.call("HGET", levelTwoKey, "completedAt")

    if status == "level_instructions" then
      if (startedRaw and startedRaw ~= "") or (endsRaw and endsRaw ~= "")
        or (completedRaw and completedRaw ~= "") then
        return nil
      end
      return status
    end

    if status == "level_countdown" then
      local countdownStartedMs = levelTwoDeadline(startedRaw)
      local countdownEndsMs = levelTwoDeadline(endsRaw)
      if not countdownStartedMs or not countdownEndsMs
        or countdownEndsMs ~= countdownStartedMs + ${LEVEL_TWO_TUNING.countdownDurationMs}
        or (completedRaw and completedRaw ~= "") then
        return nil
      end
      return status, countdownStartedMs, countdownEndsMs
    end

    local startedMs = levelTwoDeadline(startedRaw)
    local endsMs = levelTwoDeadline(endsRaw)
    if not startedMs or not endsMs or endsMs ~= startedMs + levelTwoDurationMs then
      return nil
    end

    if status == "level_in_progress" then
      if completedRaw and completedRaw ~= "" then return nil end
      return status, startedMs, endsMs
    end

    if status == "level_complete" then
      local completedMs = levelTwoDeadline(completedRaw)
      if not completedMs or completedMs < endsMs then return nil end
      return status, startedMs, endsMs, completedMs
    end

    return nil
  end

  local function normalizeLevelTwoCountdown(gameKey, levelTwoKey, status, startedMs, endsMs, incrementRevision)
    if status ~= "level_countdown" then return status, startedMs, endsMs, false end
    local nowMs = levelTwoNow()
    if nowMs < endsMs then return status, startedMs, endsMs, false end

    local roundStartedMs = endsMs
    local roundEndsMs = roundStartedMs + ${LEVEL_TWO_TUNING.roundDurationMs}
    local roundExpired = nowMs >= roundEndsMs
    local roundStartedIso = levelTwoIso(roundStartedMs)
    redis.call("HSET", levelTwoKey,
      "roundStatus", roundExpired and "level_complete" or "level_in_progress",
      "roundStartedAt", roundStartedIso,
      "roundEndsAt", levelTwoIso(roundEndsMs),
      "completedAt", roundExpired and levelTwoIso(roundEndsMs) or "")

    for _, playerId in ipairs(redis.call("SMEMBERS", gameKey .. ":players")) do
      redis.call("HSET", levelTwoKey, "readiness:" .. playerId, "false")
    end
    redis.call("DEL", levelTwoKey .. ":ready")
    for _, teamId in ipairs(redis.call("SMEMBERS", gameKey .. ":teams")) do
      local teamKey = levelTwoKey .. ":team:" .. teamId
      if redis.call("TYPE", teamKey).ok == "hash" then
        redis.call("HSET", teamKey,
          "treeLastUpdatedAt", roundStartedIso,
          "treeSyncGraceRemaining", "${LEVEL_TWO_TUNING.positionGracePxOrLanePct}",
          "dogLastUpdatedAt", roundStartedIso,
          "dogSyncGraceRemaining", "${LEVEL_TWO_TUNING.positionGracePxOrLanePct}")
      end
    end

    if incrementRevision or roundExpired then
      redis.call("HINCRBY", gameKey, "revision", 1)
    end
    return roundExpired and "level_complete" or "level_in_progress", roundStartedMs, roundEndsMs, true
  end

  local function levelTwoValidInteger(value, minimum)
    if not value or not string.match(value, "^%-?%d+$") then return false end
    local parsed = tonumber(value)
    return parsed ~= nil and parsed >= minimum and parsed == math.floor(parsed)
  end

  local function levelTwoValidNumber(value, minimum, maximum)
    if not value then return false end
    local parsed = tonumber(value)
    return parsed ~= nil and parsed >= minimum and parsed <= maximum
  end

  local function levelTwoNullable(value)
    if not value or value == "" then return cjson.null end
    return value
  end

  local function levelTwoValidOptionalIso(value)
    return not value or value == "" or levelTwoDeadline(value) ~= nil
  end

  local function levelTwoValidJsonNumber(value, minimum, maximum)
    return type(value) == "number"
      and value >= minimum
      and value <= maximum
      and value == value
      and value ~= math.huge
      and value ~= -math.huge
  end

  local function levelTwoValidJsonFields(value, fields)
    if type(value) ~= "table" then return false end
    for key in pairs(value) do
      if type(key) ~= "string" or not fields[key] then return false end
    end
    for key in pairs(fields) do
      if value[key] == nil then return false end
    end
    return true
  end

  local hungFields = { id = true, kind = true, offsetX = true, offsetY = true, points = true, hungAt = true }
  local dropFields = { dropId = true, kind = true, targetX = true, points = true, startedAt = true, landed = true }

  local function levelTwoValidHungOrnaments(value)
    if not value or not string.match(value, "^%s*%[.-%]%s*$") then return false end
    local ok, decoded = pcall(cjson.decode, value)
    if not ok or type(decoded) ~= "table" then return false end
    for index = 1, #decoded do
      local item = decoded[index]
      if not levelTwoValidJsonFields(item, hungFields)
        or type(item.id) ~= "string" or item.id == ""
        or (item.kind ~= "standard" and item.kind ~= "expensive")
        or not levelTwoValidJsonNumber(item.offsetX, levelTwoLaneMin, levelTwoLaneMax)
        or not levelTwoValidJsonNumber(item.offsetY, 0, 100)
        or not levelTwoValidJsonNumber(item.points, 0, 250)
        or item.points ~= math.floor(item.points)
        or (item.kind == "standard" and item.points ~= ${LEVEL_TWO_TUNING.standardOrnamentPoints})
        or (item.kind == "expensive" and item.points ~= ${LEVEL_TWO_TUNING.expensiveOrnamentPoints})
        or type(item.hungAt) ~= "string" or not levelTwoDeadline(item.hungAt) then
        return false
      end
    end
    return next(decoded) == nil or #decoded > 0
  end

  local function levelTwoValidActiveDrops(value)
    if not value or not string.match(value, "^%s*%[.-%]%s*$") then return false end
    local ok, decoded = pcall(cjson.decode, value)
    if not ok or type(decoded) ~= "table" then return false end
    local dropIds = {}
    for index = 1, #decoded do
      local item = decoded[index]
      if type(item) ~= "table" then return false end
      for key in pairs(item) do
        if not dropFields[key] then return false end
      end
      if item.dropId == nil or item.kind == nil or item.targetX == nil
        or item.points == nil or item.startedAt == nil then
        return false
      end
      if item.landed ~= nil and type(item.landed) ~= "boolean" then return false end
      if type(item.dropId) ~= "string" or item.dropId == "" or dropIds[item.dropId]
        or (item.kind ~= "standard" and item.kind ~= "expensive")
        or not levelTwoValidJsonNumber(item.targetX, levelTwoLaneMin, levelTwoLaneMax)
        or not levelTwoValidJsonNumber(item.points, 0, 100)
        or item.points ~= math.floor(item.points)
        or (item.kind == "standard" and item.points ~= ${LEVEL_TWO_TUNING.standardOrnamentPoints})
        or (item.kind == "expensive" and item.points ~= ${LEVEL_TWO_TUNING.expensiveOrnamentPoints})
        or type(item.startedAt) ~= "string" or not levelTwoDeadline(item.startedAt) then
        return false
      end
      dropIds[item.dropId] = true
    end
    return next(decoded) == nil or #decoded > 0
  end

  local function levelTwoTeamValid(teamKey)
    if redis.call("TYPE", teamKey).ok ~= "hash" then return false end
    local planter = redis.call("HGET", teamKey, "planterPlayerId")
    local decorator = redis.call("HGET", teamKey, "decoratorPlayerId")
    local points = redis.call("HGET", teamKey, "levelTwoPoints")
    local expensive = redis.call("HGET", teamKey, "remainingExpensiveOrnaments")
    local position = redis.call("HGET", teamKey, "treePositionX")
    local treeMode = redis.call("HGET", teamKey, "treeMode")
    local dogStatus = redis.call("HGET", teamKey, "dogStatus")
    local dogPosition = redis.call("HGET", teamKey, "dogPositionX")
    local hung = redis.call("HGET", teamKey, "hungOrnaments")
    local drops = redis.call("HGET", teamKey, "activeDrops")
    local lastDropAt = redis.call("HGET", teamKey, "lastDropAt")
    local plantReadyAt = redis.call("HGET", teamKey, "treePlantReadyAt")
    local stationarySince = redis.call("HGET", teamKey, "treeStationarySince")
    local tackledUntil = redis.call("HGET", teamKey, "treeTackledUntil")
    local lastMovedAt = redis.call("HGET", teamKey, "treeLastMovedAt")
    local treeLastUpdatedAt = redis.call("HGET", teamKey, "treeLastUpdatedAt")
    local dogSpawnedAt = redis.call("HGET", teamKey, "dogSpawnedAt")
    local dogLastUpdatedAt = redis.call("HGET", teamKey, "dogLastUpdatedAt")
    local treeSyncGraceRemaining = redis.call("HGET", teamKey, "treeSyncGraceRemaining")
    local dogSyncGraceRemaining = redis.call("HGET", teamKey, "dogSyncGraceRemaining")

    if not levelTwoValidInteger(points, 0)
      or not levelTwoValidInteger(expensive, 0)
      or tonumber(expensive) > ${LEVEL_TWO_TUNING.startingExpensiveOrnaments}
      or not levelTwoValidNumber(position, levelTwoLaneMin, levelTwoLaneMax)
      or not levelTwoValidNumber(dogPosition, levelTwoLaneMin, levelTwoLaneMax)
      or not levelTwoValidHungOrnaments(hung)
      or not levelTwoValidActiveDrops(drops)
      or not levelTwoValidOptionalIso(lastDropAt)
      or not levelTwoValidOptionalIso(plantReadyAt)
      or not levelTwoValidOptionalIso(stationarySince)
      or not levelTwoValidOptionalIso(tackledUntil)
      or not levelTwoValidOptionalIso(lastMovedAt)
      or not levelTwoValidOptionalIso(treeLastUpdatedAt)
      or not levelTwoValidOptionalIso(dogSpawnedAt)
      or not levelTwoValidOptionalIso(dogLastUpdatedAt)
      or not levelTwoValidNumber(treeSyncGraceRemaining, 0, ${LEVEL_TWO_TUNING.positionGracePxOrLanePct})
      or not levelTwoValidNumber(dogSyncGraceRemaining, 0, ${LEVEL_TWO_TUNING.positionGracePxOrLanePct}) then
      return false
    end

    if not (treeMode == "idle" or treeMode == "moving_left" or treeMode == "moving_right"
      or treeMode == "planting" or treeMode == "planted" or treeMode == "tackled") then
      return false
    end
    local hasPlantDeadline = plantReadyAt and plantReadyAt ~= ""
    local hasTackleDeadline = tackledUntil and tackledUntil ~= ""
    if (treeMode == "planting" and not hasPlantDeadline)
      or (treeMode ~= "planting" and hasPlantDeadline)
      or (treeMode == "tackled" and not hasTackleDeadline)
      or (treeMode ~= "tackled" and hasTackleDeadline) then
      return false
    end
    if not (dogStatus == "hidden" or dogStatus == "chasing" or dogStatus == "retreating") then
      return false
    end
    if planter and planter == "" then planter = nil end
    if decorator and decorator == "" then decorator = nil end
    if planter and decorator and planter == decorator then return false end
    return true
  end
`
