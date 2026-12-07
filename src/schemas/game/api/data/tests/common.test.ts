import { describe, expect, it } from "vitest"
import { ApiErrorCode } from "@/contracts/game/api/data"
import {
  ID_REGEX,
  GameIdSchema,
  TeamIdSchema,
  PlayerIdSchema,
} from "@/schemas/game/api/data/common"

const VALID_ID = "a1b2c3d4e5f6g7h8i9j0k1l2"

describe("common schemas", () => {
  describe("ID_REGEX", () => {
    it("matches a valid 24-character lowercase alphanumeric string", () => {
      expect(ID_REGEX.test(VALID_ID)).toBe(true)
      expect(ID_REGEX.test("0".repeat(24))).toBe(true)
      expect(ID_REGEX.test("z".repeat(24))).toBe(true)
    })

    it("rejects strings with invalid length, uppercase letters, or symbols", () => {
      expect(ID_REGEX.test("a".repeat(23))).toBe(false)
      expect(ID_REGEX.test("a".repeat(25))).toBe(false)
      expect(ID_REGEX.test("A1b2c3d4e5f6g7h8i9j0k1l2")).toBe(false)
      expect(ID_REGEX.test("a1b2c3d4e5f6g7h8i9j0k1l-")).toBe(false)
      expect(ID_REGEX.test("a1b2c3d4e5f6g7h8i9j0k1l ")).toBe(false)
    })
  })

  describe.each([
    {
      name: "GameIdSchema",
      schema: GameIdSchema,
      expectedError: ApiErrorCode.INVALID_GAME_ID,
    },
    {
      name: "TeamIdSchema",
      schema: TeamIdSchema,
      expectedError: ApiErrorCode.INVALID_TEAM_ID,
    },
    {
      name: "PlayerIdSchema",
      schema: PlayerIdSchema,
      expectedError: ApiErrorCode.INVALID_PLAYER_ID,
    },
  ])("$name", ({ schema, expectedError }) => {
    it("accepts a valid 24-character lowercase alphanumeric ID", () => {
      const result = schema.safeParse(VALID_ID)
      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data).toBe(VALID_ID)
      }
    })

    it.each([
      { label: "empty string", input: "" },
      { label: "too short (23 chars)", input: "a".repeat(23) },
      { label: "too long (25 chars)", input: "a".repeat(25) },
      { label: "uppercase characters", input: "A".repeat(24) },
      { label: "special characters", input: "a".repeat(23) + "_" },
      { label: "non-string number", input: 123456789012345678901234 },
      { label: "null", input: null },
      { label: "undefined", input: undefined },
    ])("rejects $label with the schema's validation error", ({ input }) => {
      const result = schema.safeParse(input)
      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.issues[0]?.message).toBe(expectedError)
      }
    })
  })
})
