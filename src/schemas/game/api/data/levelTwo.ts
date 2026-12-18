import { z } from "zod"
import { ApiErrorCode } from "@/contracts/game/api/data/error"
import {
  LEVEL_TWO_TUNING,
  LevelTwoDogStatus,
  LevelTwoDecoratorActionType,
  LevelTwoOrnamentKind,
  LevelTwoPlanterActionType,
  LevelTwoRole,
  LevelTwoTreeMode,
  type LevelTwoSnapshot,
} from "@/contracts/game/api/data/levelTwo"

const IsoDatetimeSchema = z.string().datetime()
const LanePositionSchema = z
  .number()
  .finite()
  .min(LEVEL_TWO_TUNING.laneMinX)
  .max(LEVEL_TWO_TUNING.laneMaxX)

const LevelTwoRoleSchema = z.enum([
  LevelTwoRole.PLANTER,
  LevelTwoRole.DECORATOR,
])

const LevelTwoTreeModeSchema = z.enum([
  LevelTwoTreeMode.IDLE,
  LevelTwoTreeMode.MOVING_LEFT,
  LevelTwoTreeMode.MOVING_RIGHT,
  LevelTwoTreeMode.PLANTING,
  LevelTwoTreeMode.PLANTED,
  LevelTwoTreeMode.TACKLED,
])
const LevelTwoDogStatusSchema = z.enum([
  LevelTwoDogStatus.HIDDEN,
  LevelTwoDogStatus.CHASING,
  LevelTwoDogStatus.RETREATING,
])

const NullableIsoSchema = IsoDatetimeSchema.nullable()

const LevelTwoTreeStateSchema = z
  .object({
    positionX: LanePositionSchema,
    mode: LevelTwoTreeModeSchema,
    plantReadyAt: NullableIsoSchema,
    stationarySince: NullableIsoSchema,
    tackledUntil: NullableIsoSchema,
    lastMovedAt: NullableIsoSchema,
    lastUpdatedAt: NullableIsoSchema,
  })
  .strict()

const LevelTwoDogStateSchema = z
  .object({
    status: LevelTwoDogStatusSchema,
    positionX: LanePositionSchema,
    spawnedAt: NullableIsoSchema,
    lastUpdatedAt: NullableIsoSchema,
  })
  .strict()

const LevelTwoHungOrnamentSchema = z
  .object({
    id: z.string().min(1),
    kind: z.enum([
      LevelTwoOrnamentKind.STANDARD,
      LevelTwoOrnamentKind.EXPENSIVE,
    ]),
    offsetX: LanePositionSchema,
    offsetY: z.number().finite().min(0).max(100),
    points: z
      .number()
      .int()
      .refine(
        (points) =>
          points === LEVEL_TWO_TUNING.standardOrnamentPoints ||
          points === LEVEL_TWO_TUNING.expensiveOrnamentPoints,
        { message: ApiErrorCode.INVALID_REQUEST }
      ),
    hungAt: IsoDatetimeSchema,
  })
  .strict()

const LevelTwoActiveDropSchema = z
  .object({
    dropId: z.string().min(1),
    kind: z.enum([
      LevelTwoOrnamentKind.STANDARD,
      LevelTwoOrnamentKind.EXPENSIVE,
    ]),
    targetX: LanePositionSchema,
    points: z
      .number()
      .int()
      .refine(
        (points) =>
          points === LEVEL_TWO_TUNING.standardOrnamentPoints ||
          points === LEVEL_TWO_TUNING.expensiveOrnamentPoints,
        { message: ApiErrorCode.INVALID_REQUEST }
      ),
    startedAt: IsoDatetimeSchema,
  })
  .strict()

const LevelTwoTeamStateSchema = z
  .object({
    planterPlayerId: z.string().min(1).nullable(),
    decoratorPlayerId: z.string().min(1).nullable(),
    levelTwoPoints: z.number().int().nonnegative(),
    remainingExpensiveOrnaments: z
      .number()
      .int()
      .min(0)
      .max(LEVEL_TWO_TUNING.startingExpensiveOrnaments),
    lastDropAt: NullableIsoSchema,
    tree: LevelTwoTreeStateSchema,
    dog: LevelTwoDogStateSchema,
    hungOrnaments: z.array(LevelTwoHungOrnamentSchema),
    activeDrops: z.array(LevelTwoActiveDropSchema),
  })
  .strict()

export const LevelTwoSnapshotSchema: z.ZodType<LevelTwoSnapshot> = z
  .object({
    roundStatus: z.enum([
      "level_instructions",
      "level_countdown",
      "level_in_progress",
      "level_complete",
    ]),
    roundStartedAt: NullableIsoSchema,
    roundEndsAt: NullableIsoSchema,
    completedAt: NullableIsoSchema,
    readinessByPlayerId: z.record(z.string(), z.boolean()),
    teamsById: z.record(z.string(), LevelTwoTeamStateSchema),
  })
  .strict()
  .superRefine((snapshot, context) => {
    if (snapshot.roundStatus === "level_instructions") {
      if (
        snapshot.roundStartedAt !== null ||
        snapshot.roundEndsAt !== null ||
        snapshot.completedAt !== null
      ) {
        context.addIssue({
          code: "custom",
          message: "Level Two instruction timestamps must be null",
          path: ["roundStartedAt"],
        })
      }
      if (Object.values(snapshot.readinessByPlayerId).every((ready) => ready)) {
        // Readiness may be true for the caller and teammates during instructions.
      }
    } else {
      if (snapshot.roundStartedAt === null || snapshot.roundEndsAt === null) {
        context.addIssue({
          code: "custom",
          message:
            "Level Two started and ended timestamps are required after round start",
        })
      } else {
        const expectedDuration =
          snapshot.roundStatus === "level_countdown"
            ? LEVEL_TWO_TUNING.countdownDurationMs
            : LEVEL_TWO_TUNING.roundDurationMs
        if (
          new Date(snapshot.roundEndsAt).getTime() !==
          new Date(snapshot.roundStartedAt).getTime() + expectedDuration
        ) {
          context.addIssue({
            code: "custom",
            message:
              snapshot.roundStatus === "level_countdown"
                ? "roundEndsAt must be 15 seconds after roundStartedAt"
                : "roundEndsAt must be roundDurationMs after roundStartedAt",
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
          message: "completedAt must be null while Level Two is in progress",
          path: ["completedAt"],
        })
      }
      if (snapshot.roundStatus === "level_complete") {
        if (snapshot.completedAt === null) {
          context.addIssue({
            code: "custom",
            message: "completedAt is required for Level Two completion",
            path: ["completedAt"],
          })
        } else if (
          snapshot.roundEndsAt !== null &&
          new Date(snapshot.completedAt).getTime() <
            new Date(snapshot.roundEndsAt).getTime()
        ) {
          context.addIssue({
            code: "custom",
            message: "completedAt cannot precede roundEndsAt",
            path: ["completedAt"],
          })
        }
      }

      if (Object.values(snapshot.readinessByPlayerId).some((ready) => ready)) {
        context.addIssue({
          code: "custom",
          message: "Level Two readiness must be false after the round starts",
          path: ["readinessByPlayerId"],
        })
      }

      for (const [teamId, team] of Object.entries(snapshot.teamsById)) {
        if (
          !team.planterPlayerId ||
          !team.decoratorPlayerId ||
          team.planterPlayerId === team.decoratorPlayerId
        ) {
          context.addIssue({
            code: "custom",
            message:
              "Level Two teams require distinct planter and decorator roles",
            path: ["teamsById", teamId],
          })
        }
      }
    }

    for (const [teamId, team] of Object.entries(snapshot.teamsById)) {
      const dropIds = team.activeDrops.map((drop) => drop.dropId)
      if (new Set(dropIds).size !== dropIds.length) {
        context.addIssue({
          code: "custom",
          message: "duplicate active drop id",
          path: ["teamsById", teamId, "activeDrops"],
        })
      }
    }
  })

export const LevelTwoRoleSelectBodySchema = z
  .object({ role: LevelTwoRoleSchema })
  .strict()

const MovementBodyFields = {
  positionX: LanePositionSchema.optional(),
  dogPositionX: LanePositionSchema.optional(),
}

export const LevelTwoPlanterActionBodySchema = z.union([
  z
    .object({
      action: z.literal(LevelTwoPlanterActionType.MOVE_LEFT),
      ...MovementBodyFields,
    })
    .strict(),
  z
    .object({
      action: z.literal(LevelTwoPlanterActionType.MOVE_RIGHT),
      ...MovementBodyFields,
    })
    .strict(),
  z
    .object({
      action: z.literal(LevelTwoPlanterActionType.SYNC_POSITION),
      ...MovementBodyFields,
    })
    .strict(),
  z
    .object({
      action: z.literal(LevelTwoPlanterActionType.PLANT),
      positionX: LanePositionSchema.optional(),
      dogPositionX: LanePositionSchema.optional(),
    })
    .strict()
    .superRefine((body, context) => {
      if (
        body.positionX !== undefined &&
        body.positionX <= LEVEL_TWO_TUNING.minPlantX
      ) {
        context.addIssue({
          code: "custom",
          message: ApiErrorCode.INVALID_REQUEST,
          path: ["positionX"],
        })
      }
    }),
])

export const LevelTwoDecoratorActionBodySchema = z.union([
  z
    .object({
      action: z.literal(LevelTwoDecoratorActionType.DROP),
      kind: z.enum([
        LevelTwoOrnamentKind.STANDARD,
        LevelTwoOrnamentKind.EXPENSIVE,
      ]),
      targetX: LanePositionSchema.optional(),
    })
    .strict(),
  z
    .object({
      action: z.literal(LevelTwoDecoratorActionType.LAND),
      dropId: z.string().min(1, ApiErrorCode.INVALID_REQUEST),
      landedAtX: LanePositionSchema.optional(),
    })
    .strict(),
])
