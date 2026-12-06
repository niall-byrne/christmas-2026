import { ApiErrorCode } from "@/contracts/game/api/data"
import { ApiRouteError } from "@/game/api/error/endpoint"
import { GAME_SCRIPT_RESULT } from "@/game/api/redis/scripts/resultCodes"
import { z } from "zod"

export type MessageSender = {
  name: string
  teamId: string | null
  teamName: string | null
  teamColor: string | null
}

export function messageRateLimitResultParse(result: unknown): MessageSender {
  if (!isScriptResult(result)) {
    throw new Error("Redis message script returned an invalid result")
  }

  const [resultCode, ...values] = result
  throwForScriptError(resultCode, values)
  if (resultCode !== GAME_SCRIPT_RESULT.SUCCESS) {
    throw new Error(`Redis message script returned ${resultCode}`)
  }

  const senderValues = z
    .tuple([z.string(), z.string(), z.string(), z.string()])
    .safeParse(values)
  if (!senderValues.success) {
    throw new Error("Redis message script returned invalid sender data")
  }
  const [name, teamId, teamName, teamColor] = senderValues.data

  return {
    name,
    teamId: teamId || null,
    teamName: teamName || null,
    teamColor: teamColor || null,
  }
}

function isScriptResult(value: unknown): value is Array<string | number> {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.every((item) => typeof item === "string" || typeof item === "number")
  )
}

function throwForScriptError(
  resultCode: string | number,
  values: Array<string | number>
): void {
  const routeErrors = [
    { code: ApiErrorCode.GAME_NOT_FOUND, statusCode: 404 },
    { code: ApiErrorCode.UNAUTHORIZED, statusCode: 401 },
  ]
  const routeError = routeErrors.find(({ code }) => code === resultCode)
  if (routeError)
    throw new ApiRouteError(routeError.code, routeError.statusCode)
  if (resultCode !== ApiErrorCode.RATE_LIMITED) return

  const remainingMs = Number(values[0])
  if (!Number.isFinite(remainingMs) || remainingMs < 0) {
    throw new Error("Redis message rate limit returned an invalid TTL")
  }
  throw new ApiRouteError(ApiErrorCode.RATE_LIMITED, 429, undefined, {
    "Retry-After": String(Math.max(1, Math.ceil(remainingMs / 1000))),
  })
}
