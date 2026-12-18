// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest"
import { ApiErrorCode } from "@/contracts/game/api/data"
import type { GameStatePublishInput } from "@/game/api/services/gameStatePublish"
import type { GameApiRedisClient } from "@/game/api/redis/client"
import {
  executeGameScript,
  LEVEL_TWO_SCRIPT_ERROR_STATUSES,
} from "@/game/api/redis/scripts/execute"
import { levelTwoSelectRoleScript } from "@/game/api/redis/scripts/levelTwoSelectRole"
import { redisKeys } from "@/game/api/redis/redisKeys"
import { LevelTwoRoleService } from "@/game/api/services/levelTwoRole"
import { LevelTwoRole } from "@/contracts/game/api/data/levelTwo"

vi.mock("@/game/api/redis/scripts/execute", () => ({
  executeGameScript: vi.fn(),
  LEVEL_TWO_SCRIPT_ERROR_STATUSES: {
    PLAYER_NOT_ASSIGNED: 403,
    INVALID_GAME_STATE: 409,
  },
}))

describe("LevelTwoRoleService", () => {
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

  describe("when the countdown expires during a role request", () => {
    it("publishes the promotion then rejects the inactive role action", async () => {
      vi.mocked(executeGameScript).mockResolvedValue(["ROUND_INACTIVE"])
      const service = new LevelTwoRoleService(client, {
        execute: publishExecute,
      })

      await expect(
        service.execute({
          gameId: TEST_FIXTURES.gameId,
          player: TEST_FIXTURES.player,
          role: LevelTwoRole.PLANTER,
          selected: true,
          logger: TEST_FIXTURES.logger,
        })
      ).rejects.toMatchObject({
        error: ApiErrorCode.ROUND_INACTIVE,
        statusCode: 410,
      })
      expect(publishExecute).toHaveBeenCalledWith({
        gameId: TEST_FIXTURES.gameId,
        logger: TEST_FIXTURES.logger,
        result: ["ROUND_INACTIVE"],
      })
    })
  })

  describe("when a role is selected", () => {
    let response: Awaited<ReturnType<LevelTwoRoleService["execute"]>>

    beforeEach(async () => {
      vi.mocked(executeGameScript).mockResolvedValue([
        "level_instructions",
        "",
        "",
        "",
        '["alice=1"]',
        "{}",
      ])
      response = await new LevelTwoRoleService(client, {
        execute: publishExecute,
      }).execute({
        gameId: TEST_FIXTURES.gameId,
        player: TEST_FIXTURES.player,
        role: LevelTwoRole.PLANTER,
        selected: true,
        logger: TEST_FIXTURES.logger,
      })
    })

    it("returns the lifecycle snapshot", () => {
      expect(response.roundStatus).toBe("level_instructions")
      expect(response.roundStartedAt).toBeNull()
      expect(response.roundEndsAt).toBeNull()
    })

    it("dispatches the role script and publication", () => {
      expect(executeGameScript).toHaveBeenCalledWith(
        client,
        levelTwoSelectRoleScript,
        [
          redisKeys.game(TEST_FIXTURES.gameId),
          redisKeys.gamePlayer(TEST_FIXTURES.gameId, "alice"),
          redisKeys.players(TEST_FIXTURES.gameId),
          redisKeys.teams(TEST_FIXTURES.gameId),
          redisKeys.levelTwo(TEST_FIXTURES.gameId),
        ],
        ["alice", "post", "planter"],
        LEVEL_TWO_SCRIPT_ERROR_STATUSES
      )
      expect(publishExecute).toHaveBeenCalledOnce()
    })
  })
})
