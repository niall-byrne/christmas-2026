// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { GameApiRedisClient } from "@/game/api/redis/client"
import { executeGameScript } from "@/game/api/redis/scripts/execute"
import { levelOnePassScript } from "@/game/api/redis/scripts/levelOnePass"
import { redisKeys } from "@/game/api/redis/redisKeys"
import { LevelOnePassService } from "@/game/api/services/levelOnePass"
import type { GameStatePublishInput } from "@/game/api/services/gameStatePublish"
import { ApiErrorCode } from "@/contracts/game/api/data"

vi.mock("@/game/api/redis/scripts/execute", () => ({
  executeGameScript: vi.fn(),
}))

describe("LevelOnePassService", () => {
  const TEST_FIXTURES = {
    gameId: "game123",
    player: { gameId: "game123", playerId: "player123" },
    logger: { warn: vi.fn() },
  }

  let client: Pick<GameApiRedisClient, "eval">
  let publishExecute: ReturnType<
    typeof vi.fn<(input: GameStatePublishInput) => Promise<void>>
  >

  beforeEach(() => {
    vi.restoreAllMocks()
    client = { eval: vi.fn() }
    publishExecute = vi
      .fn<(input: GameStatePublishInput) => Promise<void>>()
      .mockResolvedValue(undefined)
  })

  describe("when the passed lyric is queued for a teammate", () => {
    let response: Awaited<ReturnType<LevelOnePassService["execute"]>>

    beforeEach(async () => {
      vi.mocked(executeGameScript).mockResolvedValue(["player456", "0"])
      response = await new LevelOnePassService(client, {
        execute: publishExecute,
      }).execute({
        gameId: TEST_FIXTURES.gameId,
        player: TEST_FIXTURES.player,
        logger: TEST_FIXTURES.logger,
      })
    })

    it("returns the persisted handoff outcome", () => {
      expect(response).toEqual({
        activeLyric: null,
        queuedForPlayerId: "player456",
        droppedDuplicate: false,
      })
    })

    it("dispatches the pass without caller-supplied time or score data", () => {
      expect(executeGameScript).toHaveBeenCalledWith(
        client,
        levelOnePassScript,
        [
          redisKeys.game(TEST_FIXTURES.gameId),
          redisKeys.gamePlayer(
            TEST_FIXTURES.gameId,
            TEST_FIXTURES.player.playerId
          ),
          redisKeys.players(TEST_FIXTURES.gameId),
          redisKeys.teams(TEST_FIXTURES.gameId),
          redisKeys.levelOne(TEST_FIXTURES.gameId),
        ],
        [TEST_FIXTURES.player.playerId]
      )
    })
  })

  describe("when the pass expires the round", () => {
    let error: unknown

    beforeEach(async () => {
      vi.mocked(executeGameScript).mockResolvedValue(["ROUND_EXPIRED"])
      error = await new LevelOnePassService(client, { execute: publishExecute })
        .execute({
          gameId: TEST_FIXTURES.gameId,
          player: TEST_FIXTURES.player,
          logger: TEST_FIXTURES.logger,
        })
        .catch((caught) => caught)
    })

    it("publishes the committed expiry before returning the error", () => {
      expect(error).toMatchObject({
        error: ApiErrorCode.ROUND_EXPIRED,
        statusCode: 410,
      })
      expect(publishExecute).toHaveBeenCalledWith({
        gameId: TEST_FIXTURES.gameId,
        logger: TEST_FIXTURES.logger,
        result: ["ROUND_EXPIRED"],
      })
    })
  })
})
