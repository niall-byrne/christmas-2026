import "server-only"

export const levelOneClock = `
  local function levelOneNow()
    local time = redis.call("TIME")
    return tonumber(time[1]) * 1000 + math.floor(tonumber(time[2]) / 1000)
  end

  local function levelOneIso(ms)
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

  local function levelOneDeadline(value)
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
    if levelOneIso(result) ~= value then return nil end
    return result
  end
`
