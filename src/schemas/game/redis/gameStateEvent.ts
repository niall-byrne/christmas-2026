import { z } from "zod"
import {
  gameMessageSentEventSchema,
  type GameMessageSentEvent,
} from "@/schemas/game/redis/gameMessageSentEvent"
import {
  gameStateChangedEventSchema,
  type GameStateChangedEvent,
} from "@/schemas/game/redis/gameStateChangedEvent"
export { gameMessageSentEventSchema, gameStateChangedEventSchema }
export type { GameMessageSentEvent, GameStateChangedEvent }

export const gameEventSchema = z.discriminatedUnion("type", [
  gameStateChangedEventSchema,
  gameMessageSentEventSchema,
])
