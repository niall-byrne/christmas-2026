import { beforeEach, describe, expect, it, vi } from "vitest"
import { executeGameScript } from "@/game/api/redis/scripts/execute"
import { playerRemoveSelfScript } from "@/game/api/redis/scripts/playerRemoveSelf"
import { redisKeys } from "@/game/api/redis/redisKeys"
import { PlayerRemoveSelfService } from "@/game/api/services/playerRemoveSelf"

vi.mock("@/game/api/redis/scripts/execute", () => ({
  executeGameScript: vi.fn(),
}))

describe("PlayerRemoveSelfService", () => {
  const TEST_FIXTURES = {
    gameId: "game123",
    player: { gameId: "game123", playerId: "player123" },
    logger: { warn: vi.fn() },
  }

  const publishExecute = vi.fn().mockResolvedValue(undefined)

  beforeEach(() => {
    vi.restoreAllMocks()
    publishExecute.mockClear()
    vi.mocked(executeGameScript).mockResolvedValue(["1"])
  })

  it("removes the authorized player and publishes the committed state", async () => {
    const result = await new PlayerRemoveSelfService(
      { eval: vi.fn() },
      {
        execute: publishExecute,
      }
    ).execute({
      ...TEST_FIXTURES,
      logger: TEST_FIXTURES.logger,
    })

    expect(result).toEqual({ playerId: TEST_FIXTURES.player.playerId })
    expect(executeGameScript).toHaveBeenCalledWith(
      expect.anything(),
      playerRemoveSelfScript,
      [
        redisKeys.game(TEST_FIXTURES.gameId),
        redisKeys.players(TEST_FIXTURES.gameId),
        redisKeys.playerNames(TEST_FIXTURES.gameId),
        redisKeys.gamePlayer(
          TEST_FIXTURES.gameId,
          TEST_FIXTURES.player.playerId
        ),
      ],
      [TEST_FIXTURES.player.playerId]
    )
    expect(publishExecute).toHaveBeenCalledOnce()
  })
})
