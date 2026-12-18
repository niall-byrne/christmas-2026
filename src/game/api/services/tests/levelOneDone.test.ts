// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { GameApiRedisClient } from "@/game/api/redis/client"
import { executeGameScript } from "@/game/api/redis/scripts/execute"
import { levelOneDoneScript } from "@/game/api/redis/scripts/levelOneDone"
import { redisKeys } from "@/game/api/redis/redisKeys"
import { LevelOneDoneService } from "@/game/api/services/levelOneDone"
import type { GameStatePublishInput } from "@/game/api/services/gameStatePublish"

vi.mock("@/game/api/redis/scripts/execute", () => ({
  executeGameScript: vi.fn(),
}))

describe("LevelOneDoneService", () => {
  const TEST_FIXTURES = {
    gameId: "game123",
    player: { gameId: "game123", playerId: "player123" },
    logger: { warn: vi.fn() },
  }

  let client: Pick<GameApiRedisClient, "eval">
  let publishExecute: ReturnType<
    typeof vi.fn<(input: GameStatePublishInput) => Promise<void>>
  >
  let response: Awaited<ReturnType<LevelOneDoneService["execute"]>>

  beforeEach(async () => {
    vi.restoreAllMocks()
    client = { eval: vi.fn() }
    publishExecute = vi
      .fn<(input: GameStatePublishInput) => Promise<void>>()
      .mockResolvedValue(undefined)
    vi.mocked(executeGameScript).mockResolvedValue(["2"])
    response = await new LevelOneDoneService(client, {
      execute: publishExecute,
    }).execute({
      gameId: TEST_FIXTURES.gameId,
      player: TEST_FIXTURES.player,
      logger: TEST_FIXTURES.logger,
    })
  })

  it("returns the shared Level Two transition", () => {
    expect(response).toEqual({ currentLevel: 2 })
  })

  it("dispatches the recap transition atomically", () => {
    expect(executeGameScript).toHaveBeenCalledWith(
      client,
      levelOneDoneScript,
      [
        redisKeys.game(TEST_FIXTURES.gameId),
        redisKeys.gamePlayer(
          TEST_FIXTURES.gameId,
          TEST_FIXTURES.player.playerId
        ),
        redisKeys.players(TEST_FIXTURES.gameId),
        redisKeys.levelOne(TEST_FIXTURES.gameId),
        redisKeys.levelTwo(TEST_FIXTURES.gameId),
        redisKeys.teams(TEST_FIXTURES.gameId),
      ],
      [TEST_FIXTURES.player.playerId]
    )
  })
})
