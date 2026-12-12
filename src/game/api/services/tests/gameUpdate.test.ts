import { beforeEach, describe, expect, it, vi } from "vitest"
import type { GameApiRedisClient } from "@/game/api/redis/client"
import type { ApiEndpointLogger } from "@/contracts/game/api/logger"
import { GAME_COMPLETE_TTL_SECONDS } from "@/contracts/game/api/data"
import { executeGameScript } from "@/game/api/redis/scripts/execute"
import { gameUpdateScript } from "@/game/api/redis/scripts/gameUpdate"
import { redisKeys } from "@/game/api/redis/redisKeys"
import { GameUpdateService } from "@/game/api/services/gameUpdate"

vi.mock("@/game/api/redis/scripts/execute", () => ({
  executeGameScript: vi.fn(),
}))

describe("GameUpdateService", () => {
  const TEST_FIXTURES = {
    gameId: "test-game-id",
    body: { name: "New name", level: 2 as const },
    updatedHash: {
      name: "New name",
      level: "2",
      created_at: "2026-12-01T00:00:00.000Z",
    },
  }

  const logger = {
    warn: vi.fn(),
  } satisfies Pick<ApiEndpointLogger, "warn">
  let hgetallSpy: ReturnType<typeof vi.fn<GameApiRedisClient["hgetall"]>>
  const publishExecute = vi.fn().mockResolvedValue(undefined)

  beforeEach(() => {
    vi.restoreAllMocks()
    publishExecute.mockClear()
    hgetallSpy = vi
      .fn<GameApiRedisClient["hgetall"]>()
      .mockResolvedValue(TEST_FIXTURES.updatedHash)
    vi.mocked(executeGameScript).mockResolvedValue([2])
  })

  describe("when the game update commits successfully", () => {
    let result: Awaited<ReturnType<GameUpdateService["execute"]>>

    beforeEach(async () => {
      result = await new GameUpdateService(
        { eval: vi.fn(), hgetall: hgetallSpy },
        { execute: publishExecute }
      ).execute({
        gameId: TEST_FIXTURES.gameId,
        ...TEST_FIXTURES.body,
        logger,
      })
    })

    it("returns the refreshed game details", () => {
      expect(result).toEqual({
        gameId: TEST_FIXTURES.gameId,
        name: TEST_FIXTURES.updatedHash.name,
        level: 2,
        createdAt: TEST_FIXTURES.updatedHash.created_at,
      })
    })

    it("publishes the refreshed state after the mutation", () => {
      expect(executeGameScript).toHaveBeenCalledWith(
        expect.anything(),
        gameUpdateScript,
        redisKeys.gameExpirationKeys(TEST_FIXTURES.gameId),
        [
          TEST_FIXTURES.body.name,
          String(TEST_FIXTURES.body.level),
          String(GAME_COMPLETE_TTL_SECONDS),
          redisKeys.teamPrefix(TEST_FIXTURES.gameId),
          redisKeys.teamPlayersSuffix,
        ]
      )
      expect(publishExecute).toHaveBeenCalledWith({
        gameId: TEST_FIXTURES.gameId,
        logger,
        result: [2],
      })
    })

    it("reads the updated game hash", () => {
      expect(hgetallSpy).toHaveBeenCalledOnce()
    })
  })

  describe("when the updated game hash omits optional fields", () => {
    it("returns the established fallback values", async () => {
      hgetallSpy.mockResolvedValue({})

      const result = await new GameUpdateService(
        { eval: vi.fn(), hgetall: hgetallSpy },
        { execute: publishExecute }
      ).execute({
        gameId: TEST_FIXTURES.gameId,
        name: "New name",
        logger,
      })

      expect(result).toMatchObject({
        gameId: TEST_FIXTURES.gameId,
        name: "",
        level: 0,
      })
      expect(result.createdAt).toEqual(expect.any(String))
    })
  })
})
