// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { GameApiRedisClient } from "@/game/api/redis/client"
import { executeGameScript } from "@/game/api/redis/scripts/execute"
import { levelOneNextScript } from "@/game/api/redis/scripts/levelOneNext"
import { redisKeys } from "@/game/api/redis/redisKeys"
import { LevelOneNextService } from "@/game/api/services/levelOneNext"
import type { GameStatePublishInput } from "@/game/api/services/gameStatePublish"
import { ApiErrorCode } from "@/contracts/game/api/data"
import { LEVEL_ONE_LYRICS } from "@/game/api/levelOne/levelOneCatalogue"

vi.mock("@/game/api/redis/scripts/execute", () => ({
  executeGameScript: vi.fn(),
}))

describe("LevelOneNextService", () => {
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

  describe("when the player draws a lyric", () => {
    let response: Awaited<ReturnType<LevelOneNextService["execute"]>>

    beforeEach(async () => {
      vi.mocked(executeGameScript).mockResolvedValue([
        "carol_01",
        "Silent Night",
        "Silent night, ___ ___ ___ ___",
        "2026-12-12T19:00:01.000Z",
      ])
      response = await new LevelOneNextService(client, {
        execute: publishExecute,
      }).execute({
        gameId: TEST_FIXTURES.gameId,
        player: TEST_FIXTURES.player,
        logger: TEST_FIXTURES.logger,
      })
    })

    it("returns the server-selected active lyric", () => {
      expect(response).toEqual({
        activeLyric: {
          id: "carol_01",
          title: "Silent Night",
          prompt: "Silent night, ___ ___ ___ ___",
          drawnAt: "2026-12-12T19:00:01.000Z",
        },
      })
    })

    it("dispatches the complete catalogue for an atomic draw", () => {
      expect(executeGameScript).toHaveBeenCalledWith(
        client,
        levelOneNextScript,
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
        [
          TEST_FIXTURES.player.playerId,
          ...LEVEL_ONE_LYRICS.flatMap((lyric) => [
            lyric.id,
            lyric.title,
            lyric.prompt,
          ]),
        ]
      )
    })
  })

  describe("when the draw expires the round", () => {
    let error: unknown

    beforeEach(async () => {
      vi.mocked(executeGameScript).mockResolvedValue(["ROUND_EXPIRED"])
      error = await new LevelOneNextService(client, { execute: publishExecute })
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
