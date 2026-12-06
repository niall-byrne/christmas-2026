import { z } from "zod"
import { GameReadResponseSchema } from "@/schemas/game/api/data/game"
import { GameEventType } from "@/contracts/game/api/data"

export const gameStateChangedEventSchema = z.object({
  type: z.literal(GameEventType.STATE_CHANGED),
  data: GameReadResponseSchema,
})

export type GameStateChangedEvent = z.infer<typeof gameStateChangedEventSchema>
