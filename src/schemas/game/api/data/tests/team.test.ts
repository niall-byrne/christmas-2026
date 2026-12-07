import { describe, expect, it } from "vitest"
import { ApiErrorCode } from "@/contracts/game/api/data"
import {
  TEAM_HEX_COLOR_REGEX,
  TeamNameSchema,
  TeamColorSchema,
  TeamScoreDeltaSchema,
  TeamStateSchema,
  TeamCreateBodySchema,
  TeamScoreUpdateBodySchema,
  TeamParamsSchema,
  TeamHashSchema,
} from "@/schemas/game/api/data/team"

const VALID_GAME_ID = "a1b2c3d4e5f6g7h8i9j0k1l2"
const VALID_TEAM_ID = "z9y8x7w6v5u4t3s2r1q0p9o8"

describe("team schemas", () => {
  describe("TEAM_HEX_COLOR_REGEX", () => {
    it("matches valid 6-digit HTML hex colours", () => {
      expect(TEAM_HEX_COLOR_REGEX.test("#ef4444")).toBe(true)
      expect(TEAM_HEX_COLOR_REGEX.test("#16A34A")).toBe(true)
      expect(TEAM_HEX_COLOR_REGEX.test("#000000")).toBe(true)
      expect(TEAM_HEX_COLOR_REGEX.test("#FFFFFF")).toBe(true)
    })

    it("rejects strings without #, wrong lengths, or non-hex characters", () => {
      expect(TEAM_HEX_COLOR_REGEX.test("ef4444")).toBe(false)
      expect(TEAM_HEX_COLOR_REGEX.test("#fff")).toBe(false)
      expect(TEAM_HEX_COLOR_REGEX.test("#ef4444ff")).toBe(false)
      expect(TEAM_HEX_COLOR_REGEX.test("#gggggg")).toBe(false)
      expect(TEAM_HEX_COLOR_REGEX.test("red")).toBe(false)
    })
  })

  describe("TeamNameSchema", () => {
    it("accepts valid names and trims whitespace", () => {
      expect(TeamNameSchema.parse("  Red Pandas  ")).toBe("Red Pandas")
      expect(TeamNameSchema.parse("x".repeat(80))).toBe("x".repeat(80))
    })

    it.each([
      { label: "empty string", input: "" },
      { label: "whitespace only", input: "   " },
      { label: "exceeding 80 chars", input: "x".repeat(81) },
      { label: "non-string", input: 42 },
    ])("rejects $label with INVALID_TEAM_NAME", ({ input }) => {
      const result = TeamNameSchema.safeParse(input)
      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.issues[0]?.message).toBe(
          ApiErrorCode.INVALID_TEAM_NAME
        )
      }
    })
  })

  describe("TeamColorSchema", () => {
    it("accepts valid 6-digit HTML hex colours, trims whitespace, and normalizes to lowercase", () => {
      expect(TeamColorSchema.parse("  #ef4444  ")).toBe("#ef4444")
      expect(TeamColorSchema.parse("#16A34A")).toBe("#16a34a")
      expect(TeamColorSchema.parse("#000000")).toBe("#000000")
      expect(TeamColorSchema.parse("#FFFFFF")).toBe("#ffffff")
    })

    it.each([
      { label: "empty string", input: "" },
      { label: "whitespace only", input: "   " },
      { label: "missing hash prefix", input: "ef4444" },
      { label: "3-digit shorthand hex", input: "#fff" },
      { label: "8-digit hex with alpha", input: "#ef4444ff" },
      { label: "non-hex characters", input: "#gggggg" },
      { label: "CSS colour name", input: "red" },
      { label: "non-string", input: null },
      { label: "undefined", input: undefined },
    ])("rejects $label with INVALID_TEAM_COLOUR", ({ input }) => {
      const result = TeamColorSchema.safeParse(input)
      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.issues[0]?.message).toBe(
          ApiErrorCode.INVALID_TEAM_COLOUR
        )
      }
    })
  })

  describe("TeamScoreDeltaSchema", () => {
    it.each([{ delta: 0 }, { delta: 10 }, { delta: -5 }, { delta: 1000 }])(
      "accepts integer delta $delta",
      ({ delta }) => {
        expect(TeamScoreDeltaSchema.parse(delta)).toBe(delta)
      }
    )

    it.each([
      { label: "float", input: 1.5 },
      { label: "numeric string", input: "10" },
      { label: "NaN", input: Number.NaN },
      { label: "undefined", input: undefined },
    ])("rejects $label with INVALID_SCORE_DELTA", ({ input }) => {
      const result = TeamScoreDeltaSchema.safeParse(input)
      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.issues[0]?.message).toBe(
          ApiErrorCode.INVALID_SCORE_DELTA
        )
      }
    })
  })

  describe("TeamCreateBodySchema", () => {
    it("validates, trims, and normalizes name and hex color", () => {
      expect(
        TeamCreateBodySchema.parse({ name: " Blue Jays ", color: " #3B82F6 " })
      ).toEqual({
        name: "Blue Jays",
        color: "#3b82f6",
      })
    })
  })

  describe("TeamScoreUpdateBodySchema", () => {
    it("validates score delta payload", () => {
      expect(TeamScoreUpdateBodySchema.parse({ delta: -10 })).toEqual({
        delta: -10,
      })
    })
  })

  describe("TeamStateSchema", () => {
    it("validates team data with resource-owned player states", () => {
      expect(
        TeamStateSchema.parse({
          teamId: VALID_TEAM_ID,
          name: "Red Pandas",
          color: "#ef4444",
          score: 10,
          players: [
            {
              playerId: "m1n2b3v4c5x6z7l8k9j0h1g2",
              name: "Alice",
              ready: true,
            },
          ],
        })
      ).toEqual({
        teamId: VALID_TEAM_ID,
        name: "Red Pandas",
        color: "#ef4444",
        score: 10,
        players: [
          {
            playerId: "m1n2b3v4c5x6z7l8k9j0h1g2",
            name: "Alice",
            ready: true,
          },
        ],
      })
    })

    it("rejects a team containing an invalid player state", () => {
      expect(
        TeamStateSchema.safeParse({
          teamId: VALID_TEAM_ID,
          name: "Red Pandas",
          color: "#ef4444",
          score: 10,
          players: [
            {
              playerId: "m1n2b3v4c5x6z7l8k9j0h1g2",
              name: "Alice",
              ready: "true",
            },
          ],
        }).success
      ).toBe(false)
    })
  })

  describe("TeamParamsSchema", () => {
    it("validates gameId and teamId together", () => {
      expect(
        TeamParamsSchema.parse({
          gameId: VALID_GAME_ID,
          teamId: VALID_TEAM_ID,
        })
      ).toEqual({
        gameId: VALID_GAME_ID,
        teamId: VALID_TEAM_ID,
      })

      const invalidTeam = TeamParamsSchema.safeParse({
        gameId: VALID_GAME_ID,
        teamId: "invalid",
      })
      expect(invalidTeam.success).toBe(false)
      if (!invalidTeam.success) {
        expect(invalidTeam.error.issues[0]?.message).toBe(
          ApiErrorCode.INVALID_TEAM_ID
        )
      }
    })
  })

  describe("TeamHashSchema", () => {
    it("coerces stringified Redis score (including negative scores) and validates hex color", () => {
      expect(
        TeamHashSchema.parse({
          name: "Red Pandas",
          color: "#ef4444",
          score: "-15",
        })
      ).toEqual({
        name: "Red Pandas",
        color: "#ef4444",
        score: -15,
      })
    })

    it("rejects invalid hex colors, non-integer score strings, or empty hash", () => {
      expect(
        TeamHashSchema.safeParse({
          name: "Red Pandas",
          color: "red",
          score: "10",
        }).success
      ).toBe(false)

      expect(
        TeamHashSchema.safeParse({
          name: "Red Pandas",
          color: "#ef4444",
          score: "not-a-number",
        }).success
      ).toBe(false)

      expect(TeamHashSchema.safeParse({}).success).toBe(false)
    })
  })
})
