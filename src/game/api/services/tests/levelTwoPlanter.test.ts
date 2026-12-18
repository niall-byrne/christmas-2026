// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { GameStatePublishInput } from "@/game/api/services/gameStatePublish"
import type { GameApiRedisClient } from "@/game/api/redis/client"
import {
  executeGameScript,
  LEVEL_TWO_SCRIPT_ERROR_STATUSES,
} from "@/game/api/redis/scripts/execute"
import { levelTwoPlanterScript } from "@/game/api/redis/scripts/levelTwoPlanter"
import { redisKeys } from "@/game/api/redis/redisKeys"
import { LevelTwoPlanterService } from "@/game/api/services/levelTwoPlanter"
import { ApiErrorCode } from "@/contracts/game/api/data/error"
import { LevelTwoPlanterActionType } from "@/contracts/game/api/data/levelTwo"

vi.mock("@/game/api/redis/scripts/execute", () => ({
  executeGameScript: vi.fn(),
  LEVEL_TWO_SCRIPT_ERROR_STATUSES: {
    PLAYER_NOT_ASSIGNED: 403,
    INVALID_GAME_STATE: 409,
  },
}))

describe("LevelTwoPlanterService", () => {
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

  describe("when a movement action succeeds", () => {
    let response: Awaited<ReturnType<LevelTwoPlanterService["execute"]>>

    beforeEach(async () => {
      vi.mocked(executeGameScript).mockResolvedValue([
        "move_right",
        "20",
        "100",
        '{"positionX":20,"mode":"moving_right","plantReadyAt":null,"stationarySince":null,"tackledUntil":null,"lastMovedAt":null,"lastUpdatedAt":null}',
        '{"status":"hidden","positionX":100,"spawnedAt":null,"lastUpdatedAt":null}',
        "0",
        "[]",
        "[]",
        "4",
      ])
      response = await new LevelTwoPlanterService(client, {
        execute: publishExecute,
      }).execute({
        gameId: TEST_FIXTURES.gameId,
        player: TEST_FIXTURES.player,
        body: { action: LevelTwoPlanterActionType.MOVE_RIGHT, positionX: 20 },
        logger: TEST_FIXTURES.logger,
      })
    })

    it("parses the authoritative accepted positions and state", () => {
      expect(response).toMatchObject({
        action: "move_right",
        acceptedPositionX: 20,
        acceptedDogPositionX: 100,
        levelTwoPoints: 0,
        remainingExpensiveOrnaments: 4,
        hungOrnaments: [],
        activeDrops: [],
      })
    })

    it("dispatches complete script keys and arguments", () => {
      expect(executeGameScript).toHaveBeenCalledWith(
        client,
        levelTwoPlanterScript,
        [
          redisKeys.game("game123"),
          redisKeys.gamePlayer("game123", "alice"),
          redisKeys.players("game123"),
          redisKeys.teams("game123"),
          redisKeys.levelTwo("game123"),
        ],
        ["alice", "move_right", "20", ""],
        LEVEL_TWO_SCRIPT_ERROR_STATUSES
      )
      expect(publishExecute).toHaveBeenCalledOnce()
    })
  })

  describe("when the round is expired", () => {
    it("maps ROUND_EXPIRED to the route error", async () => {
      vi.mocked(executeGameScript).mockResolvedValue(["ROUND_EXPIRED"])
      await expect(
        new LevelTwoPlanterService(client, { execute: publishExecute }).execute(
          {
            gameId: TEST_FIXTURES.gameId,
            player: TEST_FIXTURES.player,
            body: {
              action: LevelTwoPlanterActionType.SYNC_POSITION,
              positionX: 20,
            },
            logger: TEST_FIXTURES.logger,
          }
        )
      ).rejects.toMatchObject({
        error: ApiErrorCode.ROUND_EXPIRED,
        statusCode: 410,
      })
    })
  })
})
