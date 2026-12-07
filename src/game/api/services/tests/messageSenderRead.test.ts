import { beforeEach, describe, expect, it, vi } from "vitest"
import { redisKeys } from "@/game/api/redis/redisKeys"
import { messageRateLimitScript } from "@/game/api/redis/scripts/messageRateLimit"
import { GAME_SCRIPT_RESULT } from "@/game/api/redis/scripts/resultCodes"
import { MessageSenderReadService } from "@/game/api/services/messageSenderRead"

describe("MessageSenderReadService", () => {
  const TEST_FIXTURES = {
    gameId: "game123",
    playerId: "player123",
    sender: {
      name: "Alice",
      teamId: null,
      teamName: null,
      teamColor: null,
    },
  }

  const evalSpy = vi.fn()

  beforeEach(() => {
    vi.restoreAllMocks()
    evalSpy.mockReset()
    evalSpy.mockResolvedValue([GAME_SCRIPT_RESULT.SUCCESS, "Alice", "", "", ""])
  })

  it("reads and parses sender data atomically", async () => {
    const service = new MessageSenderReadService({
      eval: evalSpy,
    })

    await expect(service.execute(TEST_FIXTURES)).resolves.toEqual(
      TEST_FIXTURES.sender
    )
    expect(evalSpy).toHaveBeenCalledWith(
      messageRateLimitScript,
      5,
      redisKeys.game(TEST_FIXTURES.gameId),
      redisKeys.players(TEST_FIXTURES.gameId),
      redisKeys.gamePlayer(TEST_FIXTURES.gameId, TEST_FIXTURES.playerId),
      redisKeys.messageRateLimit(TEST_FIXTURES.gameId, TEST_FIXTURES.playerId),
      redisKeys.teamPrefix(TEST_FIXTURES.gameId),
      TEST_FIXTURES.playerId
    )
  })
})
