import { beforeEach, describe, expect, it, vi } from "vitest"
import { executeGameScript } from "@/game/api/redis/scripts/execute"
import { playerReadySetScript } from "@/game/api/redis/scripts/playerReadySet"
import { redisKeys } from "@/game/api/redis/redisKeys"
import { PlayerReadySetService } from "@/game/api/services/playerReadySet"

vi.mock("@/game/api/redis/scripts/execute", () => ({
  executeGameScript: vi.fn(),
}))

describe("PlayerReadySetService", () => {
  const TEST_FIXTURES = {
    gameId: "game123",
    player: { gameId: "game123", playerId: "player123" },
    logger: { warn: vi.fn() },
  }

  const publishExecute = vi.fn().mockResolvedValue(undefined)
  let result: Awaited<ReturnType<PlayerReadySetService["execute"]>>

  beforeEach(() => {
    vi.restoreAllMocks()
    publishExecute.mockClear()
    vi.mocked(executeGameScript).mockResolvedValue(["1"])
  })

  describe.each([
    { ready: true, scriptValue: "1" },
    { ready: false, scriptValue: "0" },
  ])("when ready is $ready", ({ ready, scriptValue }) => {
    beforeEach(async () => {
      result = await new PlayerReadySetService(
        { eval: vi.fn() },
        {
          execute: publishExecute,
        }
      ).execute({
        ...TEST_FIXTURES,
        ready,
        logger: TEST_FIXTURES.logger,
      })
    })

    it("stores the requested state and returns it", () => {
      expect(result).toEqual({
        playerId: TEST_FIXTURES.player.playerId,
        ready,
      })
      expect(executeGameScript).toHaveBeenCalledWith(
        expect.anything(),
        playerReadySetScript,
        [
          redisKeys.game(TEST_FIXTURES.gameId),
          redisKeys.gamePlayer(
            TEST_FIXTURES.gameId,
            TEST_FIXTURES.player.playerId
          ),
          redisKeys.teams(TEST_FIXTURES.gameId),
        ],
        [scriptValue]
      )
      expect(publishExecute).toHaveBeenCalledOnce()
    })
  })
})
