import { z } from "zod"
import { ApiErrorCode } from "@/contracts/game/api/data"
import {
  GAME_COMPLETE_LEVEL,
  GAME_LOBBY_LEVEL,
  type ActiveGameLevel,
  type GameLevel,
  type GameJoinRequest,
  type GameRematchRequest,
  type GameReadResponse,
  type GameUpdateRequest,
} from "@/contracts/game/api/data"
import type { GameRouteParams } from "@/contracts/game/api/data"
import {
  BonusCardSchema,
  CardStateSchema,
  GameCardsSchema,
} from "@/schemas/game/api/data/card"
import { GameIdSchema, TeamIdSchema } from "@/schemas/game/api/data/common"
import {
  PlayerNameSchema,
  GamePlayerStateSchema,
} from "@/schemas/game/api/data/player"
import {
  TeamStandingSchema,
  TeamStateSchema,
} from "@/schemas/game/api/data/team"
import { LevelOneSnapshotSchema } from "@/schemas/game/api/data/levelOne"
import { LevelTwoSnapshotSchema } from "@/schemas/game/api/data/levelTwo"
import { GameLobbySnapshotSchema } from "@/schemas/game/api/data/lobby"

export const GameNameSchema = z
  .string({ error: ApiErrorCode.INVALID_GAME_NAME })
  .trim()
  .min(1, ApiErrorCode.INVALID_GAME_NAME)
  .max(80, ApiErrorCode.INVALID_GAME_NAME)

export const GameLevelSchema = z
  .number({ error: ApiErrorCode.INVALID_LEVEL })
  .int(ApiErrorCode.INVALID_LEVEL)
  .min(GAME_LOBBY_LEVEL, ApiErrorCode.INVALID_LEVEL)
  .max(GAME_COMPLETE_LEVEL, ApiErrorCode.INVALID_LEVEL)
  .refine(
    (level): level is GameLevel =>
      Number.isInteger(level) &&
      level >= GAME_LOBBY_LEVEL &&
      level <= GAME_COMPLETE_LEVEL,
    { message: ApiErrorCode.INVALID_LEVEL }
  )

const ActiveGameLevelSchema = z
  .number({ error: ApiErrorCode.INVALID_LEVEL })
  .int(ApiErrorCode.INVALID_LEVEL)
  .min(GAME_LOBBY_LEVEL, ApiErrorCode.INVALID_LEVEL)
  .refine((level): level is ActiveGameLevel => level < GAME_COMPLETE_LEVEL, {
    message: ApiErrorCode.INVALID_LEVEL,
  })

export const GamePasswordSchema = z
  .string({ error: ApiErrorCode.INVALID_GAME_PASSWORD })
  .trim()
  .min(1, ApiErrorCode.INVALID_GAME_PASSWORD)
  .max(128, ApiErrorCode.INVALID_GAME_PASSWORD)

export const GameCreateBodySchema = z.object({
  name: GameNameSchema,
  password: GamePasswordSchema,
  bonusCard: BonusCardSchema,
  cards: GameCardsSchema,
})

export const GameRematchBodySchema: z.ZodType<GameRematchRequest> = z.object({
  password: GamePasswordSchema,
})

export const GameJoinBodySchema: z.ZodType<GameJoinRequest> = z.object({
  password: GamePasswordSchema,
})

export const GameExpectedRevisionSchema = z
  .number({ error: ApiErrorCode.INVALID_EXPECTED_REVISION })
  .int(ApiErrorCode.INVALID_EXPECTED_REVISION)
  .positive(ApiErrorCode.INVALID_EXPECTED_REVISION)
  .safe(ApiErrorCode.INVALID_EXPECTED_REVISION)

export const GameLobbyTransitionBodySchema = z
  .object({
    level: z.literal(1, { error: ApiErrorCode.INVALID_LEVEL }),
    name: z.never().optional(),
    expectedRevision: GameExpectedRevisionSchema,
  })
  .strict()

export const GameUpdateGenericBodySchema = z
  .object({
    level: z
      .union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)], {
        error: ApiErrorCode.INVALID_LEVEL,
      })
      .optional(),
    name: GameNameSchema.optional(),
  })
  .strict()
  .refine((data) => data.level !== undefined || data.name !== undefined, {
    message: ApiErrorCode.INVALID_LEVEL,
  })

export const GameUpdateBodySchema: z.ZodType<GameUpdateRequest> = z
  .object({
    level: GameLevelSchema.optional(),
    name: GameNameSchema.optional(),
    expectedRevision: GameExpectedRevisionSchema.optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.level === 1) {
      if (
        typeof data.expectedRevision !== "number" ||
        !Number.isSafeInteger(data.expectedRevision) ||
        data.expectedRevision < 1
      ) {
        ctx.addIssue({
          code: "custom",
          message: ApiErrorCode.INVALID_EXPECTED_REVISION,
        })
      }
      if (data.name !== undefined) {
        ctx.addIssue({
          code: "custom",
          message: ApiErrorCode.INVALID_LEVEL,
        })
      }
      return
    }

    if (data.expectedRevision !== undefined) {
      ctx.addIssue({
        code: "custom",
        message: ApiErrorCode.INVALID_LEVEL,
      })
    }
    if (data.level === undefined && data.name === undefined) {
      ctx.addIssue({
        code: "custom",
        message: ApiErrorCode.INVALID_LEVEL,
      })
    }
  })

export const GameParamsSchema: z.ZodType<GameRouteParams> = z.object({
  gameId: GameIdSchema,
})

export const GameHashSchema = z.object({
  level: z.coerce.number().int().min(GAME_LOBBY_LEVEL).max(GAME_COMPLETE_LEVEL),
  revision: z.coerce.number().int().min(1),
  created_at: z.string(),
  name: z.string().min(1).max(80),
  password_hash: z.string().min(1),
  bonus_card: z.string().min(1).max(80),
})

const GameMetadataSchema = z.object({
  gameId: GameIdSchema,
  name: GameNameSchema,
  revision: z.number().int().min(1),
  createdAt: z.string(),
  currentLevel: GameLevelSchema,
  recipients: z.array(PlayerNameSchema),
})

const SnapshotBaseSchema = z.object({
  teams: z.array(TeamStateSchema),
  players: z.array(GamePlayerStateSchema),
  lobby: GameLobbySnapshotSchema,
  levels: z
    .object({
      1: LevelOneSnapshotSchema.optional(),
      2: LevelTwoSnapshotSchema.optional(),
    })
    .passthrough(),
})

const ActiveGameSnapshotSchema = SnapshotBaseSchema.extend({
  game: GameMetadataSchema.extend({
    currentLevel: ActiveGameLevelSchema,
  }).strict(),
}).strict()

const CompletedGameSnapshotSchema = SnapshotBaseSchema.extend({
  game: GameMetadataSchema.extend({
    currentLevel: z.literal(GAME_COMPLETE_LEVEL),
    completion: z
      .object({
        bonusCard: BonusCardSchema,
        cards: z.array(CardStateSchema),
        teamStandings: z.array(TeamStandingSchema),
        bonusCardWinner: z
          .object({
            teamIds: z.array(TeamIdSchema),
          })
          .strict(),
        rematch: z
          .object({
            gameId: GameIdSchema,
            password: GamePasswordSchema,
          })
          .strict()
          .optional(),
      })
      .strict(),
  }).strict(),
}).strict()

export const GameReadResponseSchema: z.ZodType<GameReadResponse> = z
  .union([ActiveGameSnapshotSchema, CompletedGameSnapshotSchema])
  .superRefine((snapshot, context) => {
    const teamIds = new Set<string>()
    for (const team of snapshot.teams) {
      if (teamIds.has(team.teamId)) {
        context.addIssue({
          code: "custom",
          message: "duplicate team id",
          path: ["teams"],
        })
      }
      teamIds.add(team.teamId)
    }

    const playerIds = new Set<string>()
    for (const player of snapshot.players) {
      if (playerIds.has(player.playerId)) {
        context.addIssue({
          code: "custom",
          message: "duplicate player id",
          path: ["players"],
        })
      }
      playerIds.add(player.playerId)
      if (player.teamId !== null && !teamIds.has(player.teamId)) {
        context.addIssue({
          code: "custom",
          message: "player references a missing team",
          path: ["players"],
        })
      }
    }

    const readinessIds = Object.keys(snapshot.lobby.readinessByPlayerId)
    if (
      readinessIds.length !== playerIds.size ||
      readinessIds.some((playerId) => !playerIds.has(playerId))
    ) {
      context.addIssue({
        code: "custom",
        message: "lobby readiness must contain exactly one entry per player",
        path: ["lobby", "readinessByPlayerId"],
      })
    }

    for (const player of snapshot.players) {
      if (
        player.teamId === null &&
        snapshot.lobby.readinessByPlayerId[player.playerId] !== false
      ) {
        context.addIssue({
          code: "custom",
          message: "unassigned players must not be ready",
          path: ["lobby", "readinessByPlayerId", player.playerId],
        })
      }
    }

    const levelOne = snapshot.levels[1]
    if (snapshot.game.currentLevel === GAME_LOBBY_LEVEL && levelOne) {
      context.addIssue({
        code: "custom",
        message: "Level One cannot exist in the lobby",
        path: ["levels", "1"],
      })
    } else if (snapshot.game.currentLevel === 1 && !levelOne) {
      context.addIssue({
        code: "custom",
        message: "Level One is required at Level One",
        path: ["levels", "1"],
      })
    }
    const levelTwo = snapshot.levels[2]
    if (snapshot.game.currentLevel < 2 && levelTwo) {
      context.addIssue({
        code: "custom",
        message: "Level Two cannot exist before Level Two",
        path: ["levels", "2"],
      })
    } else if (snapshot.game.currentLevel === 2 && !levelTwo) {
      context.addIssue({
        code: "custom",
        message: "Level Two snapshot is required at Level Two",
        path: ["levels", "2"],
      })
    }
    if (snapshot.game.currentLevel === GAME_COMPLETE_LEVEL) {
      if (!levelOne) {
        context.addIssue({
          code: "custom",
          message: "Level One snapshot is required at Level Three",
          path: ["levels", "1"],
        })
      }
      if (!levelTwo) {
        context.addIssue({
          code: "custom",
          message: "Level Two snapshot is required at Level Three",
          path: ["levels", "2"],
        })
      }

      if (!("completion" in snapshot.game)) {
        return
      }
      const completion = snapshot.game.completion
      const standingIds = new Set<string>()
      const maxScore = snapshot.teams.reduce(
        (highest, team) => Math.max(highest, team.score),
        Number.NEGATIVE_INFINITY
      )
      const winningTeamIds = snapshot.teams
        .filter((team) => team.score === maxScore)
        .map((team) => team.teamId)
        .sort((left, right) => left.localeCompare(right))

      if (completion.teamStandings.length !== snapshot.teams.length) {
        context.addIssue({
          code: "custom",
          message: "completion standings must cover every team",
          path: ["game", "completion", "teamStandings"],
        })
      }
      for (const standing of completion.teamStandings) {
        if (standingIds.has(standing.teamId)) {
          context.addIssue({
            code: "custom",
            message: "duplicate team standing",
            path: ["game", "completion", "teamStandings"],
          })
        }
        standingIds.add(standing.teamId)
        const team = snapshot.teams.find(
          (candidate) => candidate.teamId === standing.teamId
        )
        if (
          !team ||
          team.name !== standing.name ||
          team.color !== standing.color ||
          team.score !== standing.score
        ) {
          context.addIssue({
            code: "custom",
            message: "team standing does not match the authoritative team",
            path: ["game", "completion", "teamStandings"],
          })
        }
        if (standing.score === maxScore) {
          if (standing.rank !== 1 || !standing.isWinner) {
            context.addIssue({
              code: "custom",
              message: "top score must share rank 1 and isWinner",
              path: ["game", "completion", "teamStandings"],
            })
          }
        } else if (standing.isWinner) {
          context.addIssue({
            code: "custom",
            message: "only top-score teams may be winners",
            path: ["game", "completion", "teamStandings"],
          })
        }
      }

      const standingsSorted = [...completion.teamStandings].sort(
        (left, right) =>
          right.score - left.score || left.teamId.localeCompare(right.teamId)
      )
      if (
        standingsSorted.length > 0 &&
        standingsSorted.some(
          (standing, index) =>
            completion.teamStandings[index]?.teamId !== standing.teamId
        )
      ) {
        context.addIssue({
          code: "custom",
          message: "completion standings must be ranked descending",
          path: ["game", "completion", "teamStandings"],
        })
      }

      for (const [index, standing] of completion.teamStandings.entries()) {
        const expectedRank = standing.score === maxScore ? 1 : index + 1
        if (standing.rank !== expectedRank) {
          context.addIssue({
            code: "custom",
            message:
              "completion standing rank does not match its sorted position",
            path: ["game", "completion", "teamStandings", index, "rank"],
          })
        }
      }

      const winnerIds = [...completion.bonusCardWinner.teamIds].sort(
        (left, right) => left.localeCompare(right)
      )
      if (
        (snapshot.teams.length > 0 && winnerIds.length === 0) ||
        winnerIds.length !== winningTeamIds.length ||
        winnerIds.some((teamId, index) => teamId !== winningTeamIds[index])
      ) {
        context.addIssue({
          code: "custom",
          message: "bonus card winner must contain every tied top team",
          path: ["game", "completion", "bonusCardWinner", "teamIds"],
        })
      }
    }
    if (levelTwo) {
      const readinessIds = Object.keys(levelTwo.readinessByPlayerId)
      if (
        readinessIds.length !== playerIds.size ||
        readinessIds.some((playerId) => !playerIds.has(playerId))
      ) {
        context.addIssue({
          code: "custom",
          message:
            "Level Two readiness must contain exactly one entry per player",
          path: ["levels", "2", "readinessByPlayerId"],
        })
      }
      const teamIdsInLevel = Object.keys(levelTwo.teamsById)
      if (
        teamIdsInLevel.length !== teamIds.size ||
        teamIdsInLevel.some((teamId) => !teamIds.has(teamId))
      ) {
        context.addIssue({
          code: "custom",
          message: "Level Two teams must match shared teams",
          path: ["levels", "2", "teamsById"],
        })
      }
    }

    if (levelOne) {
      const levelOnePlayerIds = Object.keys(levelOne.players)
      if (
        levelOnePlayerIds.length !== playerIds.size ||
        levelOnePlayerIds.some((playerId) => !playerIds.has(playerId))
      ) {
        context.addIssue({
          code: "custom",
          message: "Level One must contain exactly one entry per player",
          path: ["levels", "1", "players"],
        })
      }

      for (const record of [
        levelOne.passedLyricsByTeamId,
        levelOne.passedAnyByTeamId,
        levelOne.completionBonusAwardedByTeamId,
      ]) {
        const recordTeamIds = Object.keys(record)
        if (
          recordTeamIds.length !== teamIds.size ||
          recordTeamIds.some((teamId) => !teamIds.has(teamId))
        ) {
          context.addIssue({
            code: "custom",
            message: "Level One team records must match shared teams",
            path: ["levels", "1"],
          })
        }
      }
    }
  })
