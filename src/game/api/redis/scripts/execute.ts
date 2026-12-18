import "server-only"
import { ApiErrorCode } from "@/contracts/game/api/data"
import { ApiRouteError } from "@/game/api/error/endpoint"
import { GAME_SCRIPT_RESULT } from "@/game/api/redis/scripts/resultCodes"
import type { GameApiRedisClient } from "@/game/api/redis/client"

const SCRIPT_ERROR_STATUSES: Partial<Record<ApiErrorCode, number>> = {
  [ApiErrorCode.GAME_NOT_FOUND]: 404,
  [ApiErrorCode.TEAM_NOT_FOUND]: 404,
  [ApiErrorCode.PLAYER_NOT_FOUND]: 404,
  [ApiErrorCode.TEAM_NAME_NOT_AVAILABLE]: 409,
  [ApiErrorCode.TEAM_COLOUR_NOT_AVAILABLE]: 409,
  [ApiErrorCode.NAME_NOT_AVAILABLE]: 409,
  [ApiErrorCode.RECIPIENT_NOT_FOUND]: 422,
  [ApiErrorCode.TEAM_FULL]: 409,
  [ApiErrorCode.TEAMS_LIMIT_REACHED]: 409,
  [ApiErrorCode.GAME_REVISION_CONFLICT]: 409,
  [ApiErrorCode.LOBBY_CONSENSUS_NOT_MET]: 409,
  [ApiErrorCode.PLAYER_IDENTITY_EXISTS]: 409,
  [ApiErrorCode.GAME_NOT_IN_LOBBY]: 409,
  [ApiErrorCode.PLAYER_NOT_ASSIGNED]: 409,
  [ApiErrorCode.REMOVE_VOTE_EXPIRED]: 409,
  [ApiErrorCode.CANNOT_REMOVE_SELF]: 409,
  [ApiErrorCode.UNAUTHORIZED]: 401,
  [ApiErrorCode.ROUND_INACTIVE]: 409,
  [ApiErrorCode.RATE_LIMITED]: 429,
  [ApiErrorCode.ROUND_EXPIRED]: 410,
  [ApiErrorCode.TEAM_NOT_READY]: 409,
  [ApiErrorCode.SLOT_OCCUPIED]: 409,
  [ApiErrorCode.NO_ACTIVE_ITEM]: 409,
  [ApiErrorCode.ACTION_CONFLICT]: 409,
  [ApiErrorCode.FORBIDDEN_ACTION]: 403,
  [ApiErrorCode.INVALID_REQUEST]: 400,
  [ApiErrorCode.INVALID_GAME_STATE]: 500,
}

export const LEVEL_TWO_SCRIPT_ERROR_STATUSES = {
  [ApiErrorCode.PLAYER_NOT_ASSIGNED]: 403,
  [ApiErrorCode.INVALID_GAME_STATE]: 409,
  [ApiErrorCode.ROUND_INACTIVE]: 410,
} satisfies Partial<Record<ApiErrorCode, number>>

function isScriptValue(value: unknown): value is string | number {
  return typeof value === "string" || typeof value === "number"
}

export async function executeGameScript(
  client: Pick<GameApiRedisClient, "eval">,
  script: string,
  keys: string[],
  args: string[] = [],
  errorStatusOverrides: Partial<Record<ApiErrorCode, number>> = {}
): Promise<Array<string | number>> {
  const result: unknown = await client.eval(
    script,
    keys.length,
    ...keys,
    ...args
  )

  if (
    !Array.isArray(result) ||
    result.length === 0 ||
    !result.every(isScriptValue)
  ) {
    throw new Error("Redis game script returned an invalid result")
  }

  const [resultCode, ...values] = result
  if (resultCode === GAME_SCRIPT_RESULT.SUCCESS) {
    return values
  }
  if (resultCode === GAME_SCRIPT_RESULT.NO_OP) {
    return [resultCode, ...values]
  }

  if (typeof resultCode === "string") {
    const errorCode = Object.values(ApiErrorCode).find(
      (code) => code === resultCode
    )
    const statusCode = errorCode
      ? (errorStatusOverrides[errorCode] ?? SCRIPT_ERROR_STATUSES[errorCode])
      : undefined

    if (errorCode && statusCode !== undefined) {
      throw new ApiRouteError(errorCode, statusCode)
    }
  }

  throw new Error(`Redis game script returned an unknown result: ${resultCode}`)
}
