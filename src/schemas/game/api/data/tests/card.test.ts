import { describe, expect, it } from "vitest"
import { ApiErrorCode } from "@/contracts/game/api/data"
import {
  BonusCardSchema,
  CardStateSchema,
  GameCardsSchema,
  GameCardsHashSchema,
} from "@/schemas/game/api/data/card"

describe("card schemas", () => {
  describe("BonusCardSchema", () => {
    it("accepts valid bonus card labels and trims whitespace", () => {
      expect(BonusCardSchema.parse("  Gold Crown  ")).toBe("Gold Crown")
      expect(BonusCardSchema.parse("b".repeat(80))).toBe("b".repeat(80))
    })

    it.each([
      { label: "empty string", input: "" },
      { label: "whitespace-only string", input: "   " },
      { label: "exceeding 80 chars", input: "b".repeat(81) },
      { label: "non-string", input: 42 },
      { label: "undefined", input: undefined },
    ])("rejects $label with INVALID_BONUS_CARD", ({ input }) => {
      const result = BonusCardSchema.safeParse(input)
      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.issues[0]?.message).toBe(
          ApiErrorCode.INVALID_BONUS_CARD
        )
      }
    })
  })

  describe("CardStateSchema", () => {
    it("parses and trims recipient and identifier", () => {
      expect(
        CardStateSchema.parse({
          recipient: "  Alice  ",
          identifier: "  Gold Star  ",
        })
      ).toEqual({
        recipient: "Alice",
        identifier: "Gold Star",
      })
    })
  })

  describe("GameCardsSchema", () => {
    it("accepts valid non-empty recipient/identifier arrays", () => {
      expect(
        GameCardsSchema.parse([
          { recipient: "Alice", identifier: "Gold Star" },
          { recipient: "Bob", identifier: "Pine Tree" },
        ])
      ).toEqual([
        { recipient: "Alice", identifier: "Gold Star" },
        { recipient: "Bob", identifier: "Pine Tree" },
      ])
    })

    it.each([
      { label: "empty array", input: [] },
      { label: "non-array", input: "Alice" },
      { label: "missing identifier", input: [{ recipient: "Alice" }] },
      {
        label: "empty recipient",
        input: [{ recipient: "   ", identifier: "Gold Star" }],
      },
      {
        label: "duplicate case-insensitive recipients",
        input: [
          { recipient: "Alice", identifier: "Gold Star" },
          { recipient: "  alice ", identifier: "Snowflake" },
        ],
      },
      {
        label: "duplicate recipients with extra internal whitespace",
        input: [
          { recipient: "Mary Jane", identifier: "Gold Star" },
          { recipient: "  mary   jane ", identifier: "Snowflake" },
        ],
      },
    ])("rejects $label with INVALID_GAME_CARDS", ({ input }) => {
      const result = GameCardsSchema.safeParse(input)
      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.issues[0]?.message).toBe(
          ApiErrorCode.INVALID_GAME_CARDS
        )
      }
    })
  })

  describe("GameCardsHashSchema", () => {
    it("parses JSON-encoded Redis card entries into CardState objects", () => {
      expect(
        GameCardsHashSchema.parse({
          alice: JSON.stringify({
            recipient: "Alice",
            identifier: "Gold Star",
          }),
          bob: JSON.stringify({ recipient: "Bob", identifier: "Pine Tree" }),
        })
      ).toEqual({
        alice: { recipient: "Alice", identifier: "Gold Star" },
        bob: { recipient: "Bob", identifier: "Pine Tree" },
      })
    })

    it("rejects malformed JSON or entries that fail CardStateSchema", () => {
      expect(
        GameCardsHashSchema.safeParse({
          alice: "{not-valid-json",
        }).success
      ).toBe(false)

      expect(
        GameCardsHashSchema.safeParse({
          alice: JSON.stringify({ recipient: "", identifier: "Gold Star" }),
        }).success
      ).toBe(false)
    })
  })
})
