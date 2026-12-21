import { z } from "zod"
import { ApiErrorCode } from "@/contracts/game/api/data/error"

const LevelOneActiveLyricSchema = z
  .object({
    id: z.string().min(1),
    title: z.string().min(1),
    prompt: z.string().min(1),
    drawnAt: z.string().datetime(),
  })
  .strict()

const LevelOneRoundStatusSchema = z.enum([
  "level_instructions",
  "level_countdown",
  "level_in_progress",
  "level_complete",
])

const LevelOnePlayerStateSchema = z
  .object({
    activeLyric: LevelOneActiveLyricSchema.nullable(),
    passedQueue: z.array(z.string()),
    answeredLyricIds: z.array(z.string()),
  })
  .strict()

export const LevelOneSnapshotSchema = z
  .object({
    roundStatus: LevelOneRoundStatusSchema,
    roundStartedAt: z.string().datetime().nullable(),
    roundEndsAt: z.string().datetime().nullable(),
    players: z.record(z.string(), LevelOnePlayerStateSchema),
    readinessByPlayerId: z.record(z.string(), z.boolean()),
    passedLyricsByTeamId: z.record(z.string(), z.array(z.string())),
    passedAnyByTeamId: z.record(z.string(), z.boolean()),
    completedAt: z.string().datetime().nullable(),
    completionBonusAwardedByTeamId: z.record(z.string(), z.boolean()),
  })
  .strict()
  .superRefine((snapshot, context) => {
    const levelPlayerIds = Object.keys(snapshot.players)
    const readinessIds = Object.keys(snapshot.readinessByPlayerId)
    if (
      levelPlayerIds.length !== readinessIds.length ||
      readinessIds.some(
        (playerId) => !Object.hasOwn(snapshot.players, playerId)
      )
    ) {
      context.addIssue({
        code: "custom",
        message:
          "Level One readiness must contain exactly one entry per player",
        path: ["readinessByPlayerId"],
      })
    }

    if (
      snapshot.roundStatus !== "level_instructions" &&
      Object.values(snapshot.readinessByPlayerId).some((ready) => ready)
    ) {
      context.addIssue({
        code: "custom",
        message: "Level One readiness must be false after the round starts",
        path: ["readinessByPlayerId"],
      })
    }

    for (const [playerId, player] of Object.entries(snapshot.players)) {
      if (new Set(player.passedQueue).size !== player.passedQueue.length) {
        context.addIssue({
          code: "custom",
          message: "duplicate passed lyric id",
          path: ["players", playerId, "passedQueue"],
        })
      }
      if (
        new Set(player.answeredLyricIds).size !== player.answeredLyricIds.length
      ) {
        context.addIssue({
          code: "custom",
          message: "duplicate answered lyric id",
          path: ["players", playerId, "answeredLyricIds"],
        })
      }
    }

    if (snapshot.roundStatus === "level_instructions") {
      for (const field of [
        "roundStartedAt",
        "roundEndsAt",
        "completedAt",
      ] as const) {
        if (snapshot[field] !== null) {
          context.addIssue({
            code: "custom",
            message: `${field} must be null before the round starts`,
            path: [field],
          })
        }
      }
    } else {
      if (snapshot.roundStartedAt === null || snapshot.roundEndsAt === null) {
        context.addIssue({
          code: "custom",
          message:
            "started and ended timestamps are required after round start",
        })
      } else {
        const expectedDuration =
          snapshot.roundStatus === "level_countdown" ? 15_000 : 120_000
        if (
          new Date(snapshot.roundEndsAt).getTime() !==
          new Date(snapshot.roundStartedAt).getTime() + expectedDuration
        ) {
          context.addIssue({
            code: "custom",
            message:
              snapshot.roundStatus === "level_countdown"
                ? "roundEndsAt must be 15 seconds after roundStartedAt"
                : "roundEndsAt must be 120 seconds after roundStartedAt",
            path: ["roundEndsAt"],
          })
        }
      }

      if (
        (snapshot.roundStatus === "level_in_progress" ||
          snapshot.roundStatus === "level_countdown") &&
        snapshot.completedAt !== null
      ) {
        context.addIssue({
          code: "custom",
          message: "completedAt must be null while the round is in progress",
          path: ["completedAt"],
        })
      }
      if (snapshot.roundStatus === "level_complete") {
        if (snapshot.completedAt === null) {
          context.addIssue({
            code: "custom",
            message: "completedAt is required for a completed round",
            path: ["completedAt"],
          })
        } else if (
          snapshot.roundStartedAt &&
          new Date(snapshot.completedAt).getTime() <
            new Date(snapshot.roundStartedAt).getTime()
        ) {
          context.addIssue({
            code: "custom",
            message: "completedAt cannot precede roundStartedAt",
            path: ["completedAt"],
          })
        }
      }
    }
  })

export const LevelOneAnswerBodySchema = z
  .object({
    answer: z.string().trim().min(1, ApiErrorCode.INVALID_REQUEST),
  })
  .strict()
  .transform((value) => ({ answer: value.answer }))
