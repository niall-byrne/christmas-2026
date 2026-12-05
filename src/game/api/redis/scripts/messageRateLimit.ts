import "server-only"
import { ApiErrorCode } from "@/contracts/game/api/data"
import { GAME_SCRIPT_RESULT } from "@/game/api/redis/scripts/resultCodes"
import { MessageRateLimitScriptError } from "@/game/api/redis/scripts/errors/messageRateLimit"

export const messageRateLimitScript = `
  local gameKey = KEYS[1]
  local playersKey = KEYS[2]
  local playerKey = KEYS[3]
  local rateLimitKey = KEYS[4]
  local teamPrefix = KEYS[5]

  if redis.call("EXISTS", gameKey) == 0 then
    return { "${ApiErrorCode.GAME_NOT_FOUND}" }
  end
  if redis.call("EXISTS", playerKey) == 0
    or redis.call("SISMEMBER", playersKey, ARGV[1]) == 0 then
    return { "${ApiErrorCode.UNAUTHORIZED}" }
  end

  local playerName = redis.call("HGET", playerKey, "name")
  if not playerName then
    return { "${ApiErrorCode.UNAUTHORIZED}" }
  end

  local teamId = redis.call("HGET", playerKey, "team_id")
  local teamName = ""
  local teamColor = ""
  if teamId then
    local teamKey = teamPrefix .. teamId
    if redis.call("EXISTS", teamKey) == 0 then
      return redis.error_reply("${MessageRateLimitScriptError.PLAYER_TEAM_NOT_FOUND}")
    end
    teamName = redis.call("HGET", teamKey, "name") or ""
    teamColor = redis.call("HGET", teamKey, "color") or ""
  end

  local attempts = redis.call("INCR", rateLimitKey)
  if attempts == 1 then
    redis.call("PEXPIRE", rateLimitKey, 10000)
  end
  local remainingMs = redis.call("PTTL", rateLimitKey)
  if remainingMs < 0 then
    return redis.error_reply("${MessageRateLimitScriptError.RATE_LIMIT_TTL_MISSING}")
  end
  if attempts > 5 then
    return { "${ApiErrorCode.RATE_LIMITED}", remainingMs }
  end

  return {
    "${GAME_SCRIPT_RESULT.SUCCESS}",
    playerName,
    teamId or "",
    teamName,
    teamColor
  }
`
