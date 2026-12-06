import { beforeEach, describe, expect, it, vi } from "vitest"
import { GameEventType } from "@/contracts/game/api/data"
import { gameStateChannel } from "@/game/api/redis/gameStateChannel"
import { MessagePublishService } from "@/game/api/services/messagePublish"
import { redisBroker } from "@/redis/api/broker"

describe("MessagePublishService", () => {
  const TEST_FIXTURES = {
    gameId: "game123",
    event: {
      type: GameEventType.MESSAGE_SENT,
      data: {
        id: "message-123",
        gameId: "game123",
        sender: {
          id: "player123",
          name: "Alice",
          teamId: null,
          teamName: null,
          teamColor: null,
        },
        text: "Hello",
        sentAt: "2026-12-01T00:00:00.000Z",
      },
    },
  } as const

  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it("publishes the message event to the game channel", async () => {
    const publishSpy = vi
      .spyOn(redisBroker, "publish")
      .mockResolvedValue(TEST_FIXTURES.event)

    await new MessagePublishService().execute(TEST_FIXTURES)

    expect(publishSpy).toHaveBeenCalledWith(
      gameStateChannel(TEST_FIXTURES.gameId),
      TEST_FIXTURES.event
    )
  })
})
