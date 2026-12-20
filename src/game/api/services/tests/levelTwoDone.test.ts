// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { GameStatePublishInput } from "@/game/api/services/gameStatePublish"
import type { GameApiRedisClient } from "@/game/api/redis/client"
import {
  executeGameScript,
  LEVEL_TWO_SCRIPT_ERROR_STATUSES,
} from "@/game/api/redis/scripts/execute"
import { levelTwoDoneScript } from "@/game/api/redis/scripts/levelTwoDone"
import { redisKeys } from "@/game/api/redis/redisKeys"
import { LevelTwoDoneService } from "@/game/api/services/levelTwoDone"
import { ApiErrorCode } from "@/contracts/game/api/data/error"

vi.mock("@/game/api/redis/scripts/execute", () => ({
  executeGameScript: vi.fn(),
  LEVEL_TWO_SCRIPT_ERROR_STATUSES: {
    PLAYER_NOT_ASSIGNED: 403,
    INVALID_GAME_STATE: 409,
  },
}))

describe("LevelTwoDoneService", () => {
  const TEST_FIXTURES = {
    gameId: "game123",
    player: { gameId: "game123", playerId: "alice" },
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

  describe("when the recap advances to Level Three", () => {
    let response: Awaited<ReturnType<LevelTwoDoneService["execute"]>>

    beforeEach(async () => {
      vi.mocked(executeGameScript).mockResolvedValue(["3"])
      response = await new LevelTwoDoneService(client, {
        execute: publishExecute,
      }).execute({
        gameId: TEST_FIXTURES.gameId,
        player: TEST_FIXTURES.player,
        logger: TEST_FIXTURES.logger,
      })
    })

    it("returns the shared Level Three transition", () => {
      expect(response).toEqual({ currentLevel: 3 })
    })

    it("dispatches the done script with complete keys", () => {
      expect(executeGameScript).toHaveBeenCalledWith(
        client,
        levelTwoDoneScript,
        [
          ...redisKeys.gameExpirationKeys("game123"),
          redisKeys.gamePlayer("game123", "alice"),
        ],
        ["alice", redisKeys.teamPrefix("game123"), redisKeys.teamPlayersSuffix],
        LEVEL_TWO_SCRIPT_ERROR_STATUSES
      )
      expect(publishExecute).toHaveBeenCalledOnce()
    })
  })

  describe("when another player still needs to acknowledge the recap", () => {
    it("returns Level Two while waiting", async () => {
      vi.mocked(executeGameScript).mockResolvedValue(["waiting"])

      await expect(
        new LevelTwoDoneService(client, { execute: publishExecute }).execute({
          gameId: TEST_FIXTURES.gameId,
          player: TEST_FIXTURES.player,
          logger: TEST_FIXTURES.logger,
        })
      ).resolves.toEqual({ currentLevel: 2 })
      expect(publishExecute).toHaveBeenCalledOnce()
    })
  })

  describe("when countdown normalization leaves the round active", () => {
    it("publishes the transition and maps ROUND_INACTIVE to 410", async () => {
      vi.mocked(executeGameScript).mockResolvedValue(["ROUND_INACTIVE"])

      await expect(
        new LevelTwoDoneService(client, { execute: publishExecute }).execute({
          gameId: TEST_FIXTURES.gameId,
          player: TEST_FIXTURES.player,
          logger: TEST_FIXTURES.logger,
        })
      ).rejects.toMatchObject({
        error: ApiErrorCode.ROUND_INACTIVE,
        statusCode: 410,
      })
      expect(publishExecute).toHaveBeenCalledOnce()
    })
  })

  describe("when the done action sees an expired round", () => {
    it("maps ROUND_EXPIRED to the route error", async () => {
      vi.mocked(executeGameScript).mockResolvedValue(["ROUND_EXPIRED"])
      await expect(
        new LevelTwoDoneService(client, { execute: publishExecute }).execute({
          gameId: TEST_FIXTURES.gameId,
          player: TEST_FIXTURES.player,
          logger: TEST_FIXTURES.logger,
        })
      ).rejects.toMatchObject({
        error: ApiErrorCode.ROUND_EXPIRED,
        statusCode: 410,
      })
    })
  })
})
