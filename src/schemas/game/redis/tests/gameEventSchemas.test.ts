import { beforeEach, describe, expect, it } from "vitest"
import { GameEventType } from "@/contracts/game/api/data"
import { gameMessageSentEventSchema } from "@/schemas/game/redis/gameMessageSentEvent"
import { gameStateChangedEventSchema } from "@/schemas/game/redis/gameStateChangedEvent"

describe("gameStateChangedEventSchema", () => {
  const TEST_FIXTURES = {
    event: {
      type: GameEventType.STATE_CHANGED,
      data: {
        game: {
          gameId: "a1b2c3d4e5f6g7h8i9j0k1l2",
          name: "Holiday Game",
          currentLevel: 0,
          revision: 1,
          createdAt: "2026-11-14T00:00:00.000Z",
          recipients: [],
        },
        teams: [],
        players: [],
        lobby: { readinessByPlayerId: {} },
        levels: {},
      },
    },
  } as const

  let result: ReturnType<typeof gameStateChangedEventSchema.safeParse>

  beforeEach(() => {
    result = gameStateChangedEventSchema.safeParse(TEST_FIXTURES.event)
  })

  it("accepts a complete game state-change event", () => {
    expect(result.success).toBe(true)
  })
})

describe("gameMessageSentEventSchema", () => {
  const TEST_FIXTURES = {
    event: {
      type: GameEventType.MESSAGE_SENT,
      data: {
        id: "123e4567-e89b-12d3-a456-426614174000",
        gameId: "a1b2c3d4e5f6g7h8i9j0k1l2",
        sender: {
          id: "b2c3d4e5f6g7h8i9j0k1l2a1",
          name: "Alice",
          teamId: null,
          teamName: null,
          teamColor: null,
        },
        text: "Hello",
        sentAt: "2026-11-14T12:00:00.000Z",
      },
    },
  } as const

  let result: ReturnType<typeof gameMessageSentEventSchema.safeParse>
  let malformedSenderResult: ReturnType<
    typeof gameMessageSentEventSchema.safeParse
  >

  beforeEach(() => {
    result = gameMessageSentEventSchema.safeParse(TEST_FIXTURES.event)
    malformedSenderResult = gameMessageSentEventSchema.safeParse({
      ...TEST_FIXTURES.event,
      data: {
        ...TEST_FIXTURES.event.data,
        sender: { ...TEST_FIXTURES.event.data.sender, id: "invalid" },
      },
    })
  })

  it("accepts a valid game message event", () => {
    expect(result.success).toBe(true)
  })

  it("rejects a message event with a malformed sender ID", () => {
    expect(malformedSenderResult.success).toBe(false)
  })
})
