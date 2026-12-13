import "server-only"

export const levelOneValidation = `
  local function levelOnePhaseState(levelOneKey)
    local status = redis.call("HGET", levelOneKey, "roundStatus")
    local startedRaw = redis.call("HGET", levelOneKey, "roundStartedAt")
    local endsRaw = redis.call("HGET", levelOneKey, "roundEndsAt")
    local completedRaw = redis.call("HGET", levelOneKey, "completedAt")

    if status == "level_instructions" then
      if (startedRaw and startedRaw ~= "") or (endsRaw and endsRaw ~= "")
        or (completedRaw and completedRaw ~= "") then
        return nil
      end
      return status
    end

    local startedMs = levelOneDeadline(startedRaw)
    local endsMs = levelOneDeadline(endsRaw)
    if not startedMs or not endsMs or endsMs ~= startedMs + 120000 then
      return nil
    end

    if status == "level_in_progress" then
      if completedRaw and completedRaw ~= "" then return nil end
      return status, startedMs, endsMs
    end

    if status == "level_complete" then
      local completedMs = levelOneDeadline(completedRaw)
      if not completedMs or completedMs < endsMs then return nil end
      return status, startedMs, endsMs, completedMs
    end

    return nil
  end

  local function validInteger(value, minimum)
    if not value or not string.match(value, "^%-?%d+$") then return false end
    local parsed = tonumber(value)
    return parsed ~= nil and parsed >= minimum and parsed == math.floor(parsed)
  end

  local function levelOneBooleanField(value)
    return value == "true" or value == "false"
  end

  local function validLevelOneActiveSlot(activeKey)
    local lyricId = redis.call("HGET", activeKey, "id")
    local title = redis.call("HGET", activeKey, "title")
    local prompt = redis.call("HGET", activeKey, "prompt")
    local drawnAt = redis.call("HGET", activeKey, "drawnAt")
    local drawnAtRaw = redis.call("HGET", activeKey, "drawnAtMs")
    if not lyricId or lyricId == "" or not title or title == ""
      or not prompt or prompt == "" or not validInteger(drawnAtRaw, 0) then
      return false
    end
    return levelOneDeadline(drawnAt) == tonumber(drawnAtRaw)
  end
`
