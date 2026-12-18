// @vitest-environment node
import { describe, expect, it } from "vitest"
import {
  LevelTwoDecoratorActionBodySchema,
  LevelTwoPlanterActionBodySchema,
  LevelTwoRoleSelectBodySchema,
  LevelTwoSnapshotSchema,
} from "@/schemas/game/api/data/levelTwo"

describe("Level Two schemas", () => {
  it("accepts role selection", () => {
    expect(LevelTwoRoleSelectBodySchema.parse({ role: "planter" })).toEqual({
      role: "planter",
    })
  })

  it("accepts planter and decorator actions", () => {
    expect(
      LevelTwoPlanterActionBodySchema.parse({
        action: "move_left",
        positionX: 20,
      })
    ).toEqual({
      action: "move_left",
      positionX: 20,
    })
    expect(
      LevelTwoDecoratorActionBodySchema.parse({
        action: "drop",
        kind: "standard",
        targetX: 50,
      })
    ).toEqual({
      action: "drop",
      kind: "standard",
      targetX: 50,
    })
  })

  it("rejects planting before the minimum lane position", () => {
    expect(
      LevelTwoPlanterActionBodySchema.safeParse({
        action: "plant",
        positionX: 10,
      }).success
    ).toBe(false)
  })

  it("accepts a valid instruction snapshot", () => {
    const result = LevelTwoSnapshotSchema.safeParse({
      roundStatus: "level_instructions",
      roundStartedAt: null,
      roundEndsAt: null,
      completedAt: null,
      readinessByPlayerId: { player: false },
      teamsById: {},
    })
    expect(result.success).toBe(true)
  })

  it("rejects strict action bodies with extra fields", () => {
    expect(
      LevelTwoRoleSelectBodySchema.safeParse({ role: "planter", extra: true })
        .success
    ).toBe(false)
    expect(
      LevelTwoDecoratorActionBodySchema.safeParse({
        action: "drop",
        kind: "standard",
        score: 500,
      }).success
    ).toBe(false)
  })

  it("rejects duplicate active drop ids", () => {
    const drop = {
      dropId: "drop-1",
      kind: "standard",
      targetX: 50,
      points: 10,
      startedAt: "2026-12-13T21:00:00.000Z",
    }
    const result = LevelTwoSnapshotSchema.safeParse({
      roundStatus: "level_in_progress",
      roundStartedAt: "2026-12-13T21:00:00.000Z",
      roundEndsAt: "2026-12-13T21:02:00.000Z",
      completedAt: null,
      readinessByPlayerId: { player: false },
      teamsById: {
        team: {
          planterPlayerId: "alice",
          decoratorPlayerId: "bob",
          levelTwoPoints: 0,
          remainingExpensiveOrnaments: 4,
          lastDropAt: null,
          tree: {
            positionX: 0,
            mode: "idle",
            plantReadyAt: null,
            stationarySince: null,
            tackledUntil: null,
            lastMovedAt: null,
            lastUpdatedAt: null,
          },
          dog: {
            status: "hidden",
            positionX: 100,
            spawnedAt: null,
            lastUpdatedAt: null,
          },
          hungOrnaments: [],
          activeDrops: [drop, drop],
        },
      },
    })
    expect(result.success).toBe(false)
  })

  it("rejects a completed snapshot with an invalid completedAt", () => {
    const result = LevelTwoSnapshotSchema.safeParse({
      roundStatus: "level_complete",
      roundStartedAt: "2026-12-13T21:00:00.000Z",
      roundEndsAt: "2026-12-13T21:02:00.000Z",
      completedAt: "2026-12-13T20:59:00.000Z",
      readinessByPlayerId: { player: false },
      teamsById: {},
    })
    expect(result.success).toBe(false)
  })
})
