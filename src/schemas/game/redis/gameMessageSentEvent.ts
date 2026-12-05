import { z } from "zod"
import type { GameMessageSentEvent as GameMessageSentEventContract } from "@/contracts/game/api/data"
import {
  GameIdSchema,
  PlayerIdSchema,
  TeamIdSchema,
} from "@/schemas/game/api/data/common"
import { MessageTextSchema } from "@/schemas/game/api/data/message"
import { TeamColorSchema, TeamNameSchema } from "@/schemas/game/api/data/team"
import { GameEventType } from "@/contracts/game/api/data"

export const gameMessageSentEventSchema = z.object({
  type: z.literal(GameEventType.MESSAGE_SENT),
  data: z.object({
    id: z.string().uuid(),
    gameId: GameIdSchema,
    sender: z.object({
      id: PlayerIdSchema,
      name: z.string().trim().min(1).max(80),
      teamId: TeamIdSchema.nullable(),
      teamName: TeamNameSchema.nullable(),
      teamColor: TeamColorSchema.nullable(),
    }),
    text: MessageTextSchema,
    sentAt: z.string().datetime(),
  }),
}) satisfies z.ZodType<GameMessageSentEventContract>

export type GameMessageSentEvent = z.infer<typeof gameMessageSentEventSchema>
