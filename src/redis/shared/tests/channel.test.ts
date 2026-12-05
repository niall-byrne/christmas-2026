import { beforeEach, describe, expect, it } from "vitest"
import { z } from "zod"
import { RedisChannel } from "@/redis/shared/channel"
import { GameEventType } from "@/contracts/game/api/data"
import { gameEventSchema } from "@/schemas/game/redis/gameStateEvent"

describe("RedisChannel", () => {
  const TEST_FIXTURES = {
    gameId: "a1b2c3d4e5f6g7h8i9j0k1l2",
    playerId: "b2c3d4e5f6g7h8i9j0k1l2a1",
    validUuid: "123e4567-e89b-12d3-a456-426614174000",
    sentAt: "2026-11-14T12:00:00.000Z",
  } as const

  const channel = new RedisChannel(
    `game:${TEST_FIXTURES.gameId}:events`,
    gameEventSchema
  )

  let validEvent: z.input<typeof gameEventSchema>
  let validationResult: z.output<typeof gameEventSchema> | undefined
  let parsedEvent: ReturnType<typeof channel.parse>

  beforeEach(() => {
    validEvent = {
      type: GameEventType.MESSAGE_SENT,
      data: {
        id: TEST_FIXTURES.validUuid,
        gameId: TEST_FIXTURES.gameId,
        sender: {
          id: TEST_FIXTURES.playerId,
          name: "Alice",
          teamId: null,
          teamName: null,
          teamColor: null,
        },
        text: "  Hello World  ",
        sentAt: TEST_FIXTURES.sentAt,
      },
    }
    validationResult = channel.validate(validEvent)
    parsedEvent = channel.parse(JSON.stringify(validEvent))
  })

  it("exposes the configured game event channel name", () => {
    expect(channel.name).toBe(`game:${TEST_FIXTURES.gameId}:events`)
  })

  it("validates and trims game message text", () => {
    expect(validationResult).toMatchObject({
      type: "game.message.sent",
      data: { text: "Hello World" },
    })
  })

  it("parses game message events", () => {
    expect(parsedEvent?.type).toBe("game.message.sent")
  })

  describe("when the event is malformed", () => {
    let malformedResult: ReturnType<typeof channel.parse>

    beforeEach(() => {
      malformedResult = channel.parse("{bad-json")
    })

    it("returns null", () => {
      expect(malformedResult).toBeNull()
    })
  })
})
