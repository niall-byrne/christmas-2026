import { z } from "zod"
import {
  GameEventType,
  type GameStateChangedEvent,
} from "@/contracts/game/api/data"
import { GameReadResponseSchema } from "@/schemas/game/api/data/game"

export const gameStateChangedEventSchema = z.object({
  type: z.literal(GameEventType.STATE_CHANGED),
  data: GameReadResponseSchema,
}) satisfies z.ZodType<GameStateChangedEvent>
