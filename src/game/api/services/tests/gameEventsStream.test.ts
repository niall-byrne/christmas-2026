import { beforeEach, describe, expect, it, vi } from "vitest"
import { gameStateChannel } from "@/game/api/redis/gameStateChannel"
import { GameEventsStreamService } from "@/game/api/services/gameEventsStream"
import { redisBroker } from "@/redis/api/broker"

describe("GameEventsStreamService", () => {
  const TEST_FIXTURES = {
    gameId: "game123",
    request: new Request("http://localhost/api/v1/games/game123/events"),
  }

  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it("creates a stream response for the game channel and request", async () => {
    const response = new Response("event stream")
    const streamSpy = vi
      .spyOn(redisBroker, "createStreamResponse")
      .mockResolvedValue(response)

    await expect(
      new GameEventsStreamService().execute(TEST_FIXTURES)
    ).resolves.toBe(response)

    expect(streamSpy).toHaveBeenCalledWith(
      gameStateChannel(TEST_FIXTURES.gameId),
      TEST_FIXTURES.request
    )
  })
})
