import { beforeEach, describe, expect, it } from "vitest"
import type { GameCreateRequest } from "@/contracts/game/api/data"
import { gameCreateDataValidate } from "@/cli/commands/game-create/gameCreateData"
import { CliBaseError } from "@/cli/lib/error/bases/cliBaseError"

describe("gameCreateDataValidate", () => {
  const TEST_FIXTURES = {
    validGame: {
      name: "Christmas Card Showdown",
      password: "rudolph & friends",
      bonusCard: "Gold Crown",
      cards: [
        { recipient: "Alice", identifier: "Gold Star" },
        { recipient: "Bob", identifier: "Pine Tree" },
      ],
    } satisfies GameCreateRequest,
  }

  describe("when game data matches the game-create schema", () => {
    let parsedData: GameCreateRequest

    beforeEach(() => {
      parsedData = gameCreateDataValidate(TEST_FIXTURES.validGame)
    })

    it("returns the validated game data", () => {
      expect(parsedData).toEqual(TEST_FIXTURES.validGame)
    })
  })

  describe("when game data contains an invalid card list", () => {
    let error: unknown

    beforeEach(() => {
      try {
        gameCreateDataValidate({
          ...TEST_FIXTURES.validGame,
          cards: [],
        })
      } catch (caught) {
        error = caught
      }
    })

    it("reports the card validation issue", () => {
      expect(error).toMatchObject({
        message: expect.stringContaining("cards: Invalid cards"),
      })
    })
  })

  describe("when the input is not an object", () => {
    let error: unknown

    beforeEach(() => {
      try {
        gameCreateDataValidate(null)
      } catch (caught) {
        error = caught
      }
    })

    it("rejects the value with a CLI validation error", () => {
      expect(error).toBeInstanceOf(CliBaseError)
    })
  })
})
