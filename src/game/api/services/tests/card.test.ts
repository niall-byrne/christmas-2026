import { beforeEach, describe, expect, it } from "vitest"
import { cardEntrySerialize } from "@/game/api/services/card"

describe("cardEntrySerialize", () => {
  const TEST_FIXTURES = {
    recipient: "  Mary   Jane  ",
    identifier: "  card\t  42 ",
    expectedEntry: {
      recipient: "Mary Jane",
      identifier: "card 42",
    },
  }

  describe("when a card entry contains surrounding and repeated whitespace", () => {
    let serializedEntry: string

    beforeEach(() => {
      serializedEntry = cardEntrySerialize(
        TEST_FIXTURES.recipient,
        TEST_FIXTURES.identifier
      )
    })

    it("serializes normalized recipient and identifier values", () => {
      expect(JSON.parse(serializedEntry)).toEqual(TEST_FIXTURES.expectedEntry)
    })
  })
})
