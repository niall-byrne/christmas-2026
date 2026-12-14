// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { GameApiRedisClient } from "@/game/api/redis/client"
import { executeGameScript } from "@/game/api/redis/scripts/execute"
import { levelOneReadyScript } from "@/game/api/redis/scripts/levelOneReady"
import { redisKeys } from "@/game/api/redis/redisKeys"
import { LevelOneReadyService } from "@/game/api/services/levelOneReady"
import type { GameStatePublishInput } from "@/game/api/services/gameStatePublish"
import { LEVEL_ONE_LYRICS } from "@/game/api/levelOne/levelOneCatalogue"

vi.mock("@/game/api/redis/scripts/execute", () => ({
  executeGameScript: vi.fn(),
}))

describe("LevelOneReadyService", () => {
  const TEST_FIXTURES = {
    gameId: "game123",
    player: { gameId: "game123", playerId: "player123" },
    logger: { warn: vi.fn() },
    now: Date.parse("2026-12-12T19:00:00.000Z"),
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

  describe("when the final claimed player confirms ready", () => {
    let response: Awaited<ReturnType<LevelOneReadyService["execute"]>>

    beforeEach(async () => {
      vi.mocked(executeGameScript).mockResolvedValue([
        "1",
        "level_countdown",
        "2026-12-12T19:00:00.000Z",
        "2026-12-12T19:00:15.000Z",
      ])
      response = await new LevelOneReadyService(
        client,
        { execute: publishExecute },
        () => TEST_FIXTURES.now
      ).execute({
        gameId: TEST_FIXTURES.gameId,
        player: TEST_FIXTURES.player,
        ready: true,
        logger: TEST_FIXTURES.logger,
      })
    })

    it("returns the authoritative round start timestamps", () => {
      expect(response).toEqual({
        roundStatus: "level_countdown",
        ready: true,
        roundStartedAt: "2026-12-12T19:00:00.000Z",
        roundEndsAt: "2026-12-12T19:00:15.000Z",
      })
    })

    it("dispatches the ready script with the complete catalogue", () => {
      const seed =
        TEST_FIXTURES.now ^
        TEST_FIXTURES.player.playerId
          .split("")
          .reduce((sum, character) => sum + character.charCodeAt(0), 0)
      expect(executeGameScript).toHaveBeenCalledWith(
        client,
        levelOneReadyScript,
        [
          redisKeys.game(TEST_FIXTURES.gameId),
          redisKeys.gamePlayer(
            TEST_FIXTURES.gameId,
            TEST_FIXTURES.player.playerId
          ),
          redisKeys.players(TEST_FIXTURES.gameId),
          redisKeys.teams(TEST_FIXTURES.gameId),
          redisKeys.levelOne(TEST_FIXTURES.gameId),
          redisKeys.levelOneReady(TEST_FIXTURES.gameId),
        ],
        [
          "1",
          String(seed),
          ...LEVEL_ONE_LYRICS.flatMap((lyric) => [
            lyric.id,
            lyric.title,
            lyric.prompt,
          ]),
        ]
      )
    })
  })

  describe("when a Redis readiness mutation commits and then returns an error", () => {
    it("publishes the refreshed snapshot before rethrowing", async () => {
      const error = new Error("countdown expired")
      vi.mocked(executeGameScript).mockRejectedValue(error)

      await expect(
        new LevelOneReadyService(
          client,
          { execute: publishExecute },
          () => TEST_FIXTURES.now
        ).execute({
          gameId: TEST_FIXTURES.gameId,
          player: TEST_FIXTURES.player,
          ready: false,
          logger: TEST_FIXTURES.logger,
        })
      ).rejects.toBe(error)

      expect(publishExecute).toHaveBeenCalledWith({
        gameId: TEST_FIXTURES.gameId,
        logger: TEST_FIXTURES.logger,
      })
    })
  })

  describe("when the player cancels readiness", () => {
    let response: Awaited<ReturnType<LevelOneReadyService["execute"]>>

    beforeEach(async () => {
      vi.mocked(executeGameScript).mockResolvedValue([
        "0",
        "level_instructions",
      ])
      response = await new LevelOneReadyService(
        client,
        { execute: publishExecute },
        () => TEST_FIXTURES.now
      ).execute({
        gameId: TEST_FIXTURES.gameId,
        player: TEST_FIXTURES.player,
        ready: false,
        logger: TEST_FIXTURES.logger,
      })
    })

    it("keeps the round in instructions", () => {
      expect(response).toEqual({
        roundStatus: "level_instructions",
        ready: false,
        roundStartedAt: null,
        roundEndsAt: null,
      })
    })
  })
})
