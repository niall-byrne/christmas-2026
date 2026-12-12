import { z } from "zod"
import { ApiErrorCode } from "@/contracts/game/api/data"
import type {
  TeamCreateRequest,
  TeamRouteParams,
  TeamScoreUpdateRequest,
} from "@/contracts/game/api/data"
import { GameIdSchema, TeamIdSchema } from "@/schemas/game/api/data/common"
import { PlayerStateSchema } from "@/schemas/game/api/data/player"

export const TEAM_HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/

export const TeamNameSchema = z
  .string({ error: ApiErrorCode.INVALID_TEAM_NAME })
  .trim()
  .min(1, ApiErrorCode.INVALID_TEAM_NAME)
  .max(80, ApiErrorCode.INVALID_TEAM_NAME)

export const TeamColorSchema = z
  .string({ error: ApiErrorCode.INVALID_TEAM_COLOUR })
  .trim()
  .regex(TEAM_HEX_COLOR_REGEX, ApiErrorCode.INVALID_TEAM_COLOUR)
  .transform((val) => val.toLowerCase())

export const TeamScoreDeltaSchema = z
  .number({ error: ApiErrorCode.INVALID_SCORE_DELTA })
  .int(ApiErrorCode.INVALID_SCORE_DELTA)

export const TeamCreateBodySchema: z.ZodType<TeamCreateRequest> = z.object({
  name: TeamNameSchema,
  color: TeamColorSchema,
})

export const TeamScoreUpdateBodySchema: z.ZodType<TeamScoreUpdateRequest> =
  z.object({
    delta: TeamScoreDeltaSchema,
  })

export const TeamStateSchema = z.object({
  teamId: TeamIdSchema,
  name: TeamNameSchema,
  color: TeamColorSchema,
  score: z.number().int(),
  players: z.array(PlayerStateSchema),
})

export const TeamParamsSchema: z.ZodType<TeamRouteParams> = z.object({
  gameId: GameIdSchema,
  teamId: TeamIdSchema,
})

export const TeamHashSchema = z.object({
  name: z.string().min(1).max(80),
  color: z.string().regex(TEAM_HEX_COLOR_REGEX),
  score: z.coerce.number().int(),
})
