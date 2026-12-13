// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest"
import {
  LevelOneAnswerBodySchema,
  LevelOneSnapshotSchema,
} from "@/schemas/game/api/data/levelOne"
import { ApiErrorCode } from "@/contracts/game/api/data"

describe("Level One schemas", () => {
  const TEST_FIXTURES = {
    snapshot: {
      roundStatus: "level_in_progress",
      roundStartedAt: "2026-12-12T19:00:00.000Z",
      roundEndsAt: "2026-12-12T19:02:00.000Z",
      readinessByPlayerId: { player123: false },
      players: {
        player123: {
          activeLyric: {
            id: "carol_01",
            title: "Silent Night",
            prompt: "Silent night, ___ ___ ___ ___",
            drawnAt: "2026-12-12T19:00:01.000Z",
          },
          passedQueue: [],
          answeredLyricIds: ["carol_02"],
        },
      },
      passedLyricsByTeamId: { team123: [] },
      passedAnyByTeamId: { team123: false },
      completedAt: null,
      completionBonusAwardedByTeamId: { team123: false },
    },
  }

  describe("when a valid active snapshot is parsed", () => {
    let parsed: unknown

    beforeEach(() => {
      parsed = LevelOneSnapshotSchema.parse(TEST_FIXTURES.snapshot)
    })

    it("returns the complete Level One state", () => {
      expect(parsed).toEqual(TEST_FIXTURES.snapshot)
    })
  })

  describe("when readiness contains an unknown player", () => {
    let result: ReturnType<typeof LevelOneSnapshotSchema.safeParse>

    beforeEach(() => {
      result = LevelOneSnapshotSchema.safeParse({
        ...TEST_FIXTURES.snapshot,
        readinessByPlayerId: { unknown: false },
      })
    })

    it("rejects the snapshot", () => {
      expect(result.success).toBe(false)
    })
  })

  describe("when an active round contains a true readiness value", () => {
    let result: ReturnType<typeof LevelOneSnapshotSchema.safeParse>

    beforeEach(() => {
      result = LevelOneSnapshotSchema.safeParse({
        ...TEST_FIXTURES.snapshot,
        readinessByPlayerId: { player123: true },
      })
    })

    it("rejects the snapshot", () => {
      expect(result.success).toBe(false)
    })
  })

  describe("when a player queue contains a duplicate lyric", () => {
    let result: ReturnType<typeof LevelOneSnapshotSchema.safeParse>

    beforeEach(() => {
      result = LevelOneSnapshotSchema.safeParse({
        ...TEST_FIXTURES.snapshot,
        players: {
          player123: {
            ...TEST_FIXTURES.snapshot.players.player123,
            passedQueue: ["carol_03", "carol_03"],
          },
        },
      })
    })

    it("rejects the snapshot", () => {
      expect(result.success).toBe(false)
    })
  })

  describe("when round timestamps do not span 120 seconds", () => {
    let result: ReturnType<typeof LevelOneSnapshotSchema.safeParse>

    beforeEach(() => {
      result = LevelOneSnapshotSchema.safeParse({
        ...TEST_FIXTURES.snapshot,
        roundEndsAt: "2026-12-12T19:01:00.000Z",
      })
    })

    it("rejects the inconsistent round", () => {
      expect(result.success).toBe(false)
    })
  })

  describe.each([
    {
      label: "instructions with a start time",
      change: {
        roundStatus: "level_instructions",
        roundStartedAt: "2026-12-12T19:00:00.000Z",
        roundEndsAt: null,
      },
    },
    {
      label: "an active round without a deadline",
      change: { roundEndsAt: null },
    },
    {
      label: "a completed round without completedAt",
      change: { roundStatus: "level_complete", completedAt: null },
    },
    {
      label: "an active round with completedAt",
      change: { completedAt: "2026-12-12T19:02:00.000Z" },
    },
  ])("when $label", ({ change }) => {
    it("rejects the phase-inconsistent snapshot", () => {
      expect(
        LevelOneSnapshotSchema.safeParse({
          ...TEST_FIXTURES.snapshot,
          ...change,
        }).success
      ).toBe(false)
    })
  })

  describe.each([
    { label: "empty", answer: "" },
    { label: "whitespace-only", answer: "   " },
  ])("when an answer is $label", ({ answer }) => {
    let result: ReturnType<typeof LevelOneAnswerBodySchema.safeParse>

    beforeEach(() => {
      result = LevelOneAnswerBodySchema.safeParse({ answer })
    })

    it("returns the shared invalid request code", () => {
      expect(result.success).toBe(false)
      expect(result.error?.issues[0]?.message).toBe(
        ApiErrorCode.INVALID_REQUEST
      )
    })
  })
})
