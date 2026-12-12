import { z } from "zod"
import {
  gameMessageSentEventSchema,
  type GameMessageSentEvent,
} from "@/schemas/game/redis/gameMessageSentEvent"
import { gameStateChangedEventSchema } from "@/schemas/game/redis/gameStateChangedEvent"
import type { GameStateChangedEvent } from "@/contracts/game/api/data"
export type { GameMessageSentEvent, GameStateChangedEvent }

export const gameEventSchema = z.discriminatedUnion("type", [
  gameStateChangedEventSchema,
  gameMessageSentEventSchema,
])
