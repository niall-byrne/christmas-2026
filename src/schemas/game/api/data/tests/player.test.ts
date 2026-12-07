import { describe, expect, it } from "vitest"
import { ApiErrorCode } from "@/contracts/game/api/data"
import {
  PlayerNameSchema,
  PlayerClaimBodySchema,
  PlayerStateSchema,
  PlayerUnassignedStateSchema,
  PlayerParamsSchema,
  PlayerHashSchema,
} from "@/schemas/game/api/data/player"

const VALID_GAME_ID = "a1b2c3d4e5f6g7h8i9j0k1l2"
const VALID_TEAM_ID = "z9y8x7w6v5u4t3s2r1q0p9o8"
const VALID_PLAYER_ID = "m1n2b3v4c5x6z7l8k9j0h1g2"

describe("player schemas", () => {
  describe("PlayerNameSchema", () => {
    it("accepts valid player names and trims whitespace", () => {
      expect(PlayerNameSchema.parse("  Alice  ")).toBe("Alice")
      expect(PlayerNameSchema.parse("p".repeat(80))).toBe("p".repeat(80))
    })

    it.each([
      { label: "empty string", input: "" },
      { label: "whitespace only", input: "   " },
      { label: "exceeding 80 chars", input: "p".repeat(81) },
      { label: "non-string", input: 101 },
      { label: "undefined", input: undefined },
    ])("rejects $label with INVALID_PLAYER_NAME", ({ input }) => {
      const result = PlayerNameSchema.safeParse(input)
      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.issues[0]?.message).toBe(
          ApiErrorCode.INVALID_PLAYER_NAME
        )
      }
    })
  })

  describe("PlayerClaimBodySchema", () => {
    it("parses and trims player name", () => {
      expect(PlayerClaimBodySchema.parse({ name: "  Bob  " })).toEqual({
        name: "Bob",
      })
    })
  })

  describe("PlayerStateSchema", () => {
    it("validates the player state fields", () => {
      expect(
        PlayerStateSchema.parse({
          playerId: VALID_PLAYER_ID,
          name: "Alice",
          ready: true,
        })
      ).toEqual({
        playerId: VALID_PLAYER_ID,
        name: "Alice",
        ready: true,
      })
    })

    it("rejects a non-boolean ready state", () => {
      expect(
        PlayerStateSchema.safeParse({
          playerId: VALID_PLAYER_ID,
          name: "Alice",
          ready: "true",
        }).success
      ).toBe(false)
    })
  })

  describe("PlayerUnassignedStateSchema", () => {
    it("validates unassigned players as not ready", () => {
      expect(
        PlayerUnassignedStateSchema.parse({
          playerId: VALID_PLAYER_ID,
          name: "Alice",
          ready: false,
        })
      ).toEqual({
        playerId: VALID_PLAYER_ID,
        name: "Alice",
        ready: false,
      })
    })

    it("rejects a ready unassigned player", () => {
      expect(
        PlayerUnassignedStateSchema.safeParse({
          playerId: VALID_PLAYER_ID,
          name: "Alice",
          ready: true,
        }).success
      ).toBe(false)
    })
  })

  describe("PlayerParamsSchema", () => {
    it("validates gameId, teamId, and playerId together", () => {
      expect(
        PlayerParamsSchema.parse({
          gameId: VALID_GAME_ID,
          teamId: VALID_TEAM_ID,
          playerId: VALID_PLAYER_ID,
        })
      ).toEqual({
        gameId: VALID_GAME_ID,
        teamId: VALID_TEAM_ID,
        playerId: VALID_PLAYER_ID,
      })

      const invalidPlayer = PlayerParamsSchema.safeParse({
        gameId: VALID_GAME_ID,
        teamId: VALID_TEAM_ID,
        playerId: "short",
      })
      expect(invalidPlayer.success).toBe(false)
      if (!invalidPlayer.success) {
        expect(invalidPlayer.error.issues[0]?.message).toBe(
          ApiErrorCode.INVALID_PLAYER_ID
        )
      }
    })
  })

  describe("PlayerHashSchema", () => {
    it("parses valid Redis player hash including ready state", () => {
      expect(PlayerHashSchema.parse({ name: "Alice", ready: "1" })).toEqual({
        name: "Alice",
        ready: true,
      })

      expect(PlayerHashSchema.parse({ name: "Bob", ready: "0" })).toEqual({
        name: "Bob",
        ready: false,
      })

      expect(PlayerHashSchema.parse({ name: "Charlie" })).toEqual({
        name: "Charlie",
        ready: false,
      })
    })

    it("rejects empty hash or oversized name", () => {
      expect(PlayerHashSchema.safeParse({}).success).toBe(false)
      expect(PlayerHashSchema.safeParse({ name: "" }).success).toBe(false)
      expect(PlayerHashSchema.safeParse({ name: "a".repeat(81) }).success).toBe(
        false
      )
    })
  })
})
