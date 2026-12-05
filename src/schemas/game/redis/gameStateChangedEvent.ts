import { z } from "zod"
import { GetGameResponseSchema } from "@/schemas/game/api/game"
import { GameEventType } from "@/contracts/game/api/data"

export const gameStateChangedEventSchema = z.object({
  type: z.literal(GameEventType.STATE_CHANGED),
  data: GetGameResponseSchema,
})

export type GameStateChangedEvent = z.infer<typeof gameStateChangedEventSchema>
