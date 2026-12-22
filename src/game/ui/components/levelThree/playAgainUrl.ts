import { GameIdSchema, GamePasswordSchema } from "@/schemas/game/api/data"

export function buildPlayAgainUrl(
  origin: string,
  gameId: string,
  password: string
): string | null {
  if (!GameIdSchema.safeParse(gameId).success) return null
  if (!GamePasswordSchema.safeParse(password).success) return null

  const url = new URL(`/play/game/${encodeURIComponent(gameId)}`, origin)
  url.searchParams.set("password", password.trim())
  return url.toString()
}
