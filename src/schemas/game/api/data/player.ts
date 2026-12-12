import { z } from "zod"
import { ApiErrorCode } from "@/contracts/game/api/data"
import {
  type PlayerClaimRequest,
  type PlayerRouteParams,
} from "@/contracts/game/api/data"
import {
  GameIdSchema,
  TeamIdSchema,
  PlayerIdSchema,
} from "@/schemas/game/api/data/common"

export const PlayerNameSchema = z
  .string({ error: ApiErrorCode.INVALID_PLAYER_NAME })
  .trim()
  .min(1, ApiErrorCode.INVALID_PLAYER_NAME)
  .max(80, ApiErrorCode.INVALID_PLAYER_NAME)

export const PlayerClaimBodySchema: z.ZodType<PlayerClaimRequest> = z.object({
  name: PlayerNameSchema,
})

export const PlayerStateSchema = z.object({
  playerId: PlayerIdSchema,
  name: PlayerNameSchema,
  ready: z.boolean(),
})

export const PlayerUnassignedStateSchema = z.object({
  playerId: PlayerIdSchema,
  name: PlayerNameSchema,
  ready: z.literal(false),
})

export const PlayerParamsSchema: z.ZodType<PlayerRouteParams> = z.object({
  gameId: GameIdSchema,
  teamId: TeamIdSchema,
  playerId: PlayerIdSchema,
})

export const PlayerRemovalVoteParamsSchema = z.object({
  gameId: GameIdSchema,
  playerId: PlayerIdSchema,
})

export const PlayerHashSchema = z.object({
  name: z.string().min(1).max(80),
  ready: z
    .preprocess(
      (val) => val === "1" || val === "true" || val === true,
      z.boolean()
    )
    .default(false),
})
