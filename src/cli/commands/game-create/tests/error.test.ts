import { beforeEach, describe, expect, it } from "vitest"
import { GameCreateResponseError } from "@/cli/commands/game-create/error"

describe("GameCreateResponseError", () => {
  const TEST_FIXTURES = {
    missingIdMessage: "The API response did not contain a game ID",
    invalidIdMessage: "The API response contained an invalid game ID",
  }

  describe("when the response is missing a game ID", () => {
    let error: GameCreateResponseError

    beforeEach(() => {
      error = GameCreateResponseError.missingGameId()
    })

    it("creates a response error with the missing-ID message", () => {
      expect(error).toBeInstanceOf(GameCreateResponseError)
      expect(error.name).toBe("GameCreateResponseError")
      expect(error.message).toBe(TEST_FIXTURES.missingIdMessage)
    })
  })

  describe("when the response contains an invalid game ID", () => {
    let error: GameCreateResponseError

    beforeEach(() => {
      error = GameCreateResponseError.invalidGameId()
    })

    it("creates a response error with the invalid-ID message", () => {
      expect(error).toBeInstanceOf(GameCreateResponseError)
      expect(error.name).toBe("GameCreateResponseError")
      expect(error.message).toBe(TEST_FIXTURES.invalidIdMessage)
    })
  })
})
