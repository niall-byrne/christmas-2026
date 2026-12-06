import { GameIdSchema } from "@/schemas/game/api/data/common"
import { GameCreateResponseError } from "@/cli/commands/game-create/error"

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

export function gameCreateResponseParse(
  payload: unknown,
  responseField = "gameId"
): string {
  const gameId = isRecord(payload) ? payload[responseField] : undefined
  if (typeof gameId !== "string") {
    throw GameCreateResponseError.missingGameId()
  }

  const parsed = GameIdSchema.safeParse(gameId)
  if (!parsed.success) {
    throw GameCreateResponseError.invalidGameId()
  }
  return parsed.data
}
