import { describe, expect, it } from "vitest"
import { buildPlayAgainUrl } from "@/game/ui/components/levelThree/playAgainUrl"

describe("buildPlayAgainUrl", () => {
  const TEST_FIXTURES = {
    origin: "https://christmas.example",
    gameId: "a".repeat(24),
  } as const

  describe("when the rematch values are valid", () => {
    it("builds an encoded lobby invitation URL", () => {
      expect(
        buildPlayAgainUrl(
          TEST_FIXTURES.origin,
          TEST_FIXTURES.gameId,
          "Rudolph & Sleigh"
        )
      ).toBe(
        "https://christmas.example/play/game/aaaaaaaaaaaaaaaaaaaaaaaa?password=Rudolph+%26+Sleigh"
      )
    })
  })

  describe("when the game ID is invalid", () => {
    it("rejects the redirect URL", () => {
      expect(
        buildPlayAgainUrl(TEST_FIXTURES.origin, "invalid", "password")
      ).toBeNull()
    })
  })

  describe("when the password is blank", () => {
    it("rejects the redirect URL", () => {
      expect(
        buildPlayAgainUrl(TEST_FIXTURES.origin, TEST_FIXTURES.gameId, "   ")
      ).toBeNull()
    })
  })
})
