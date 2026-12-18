// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { GameStatePublishInput } from "@/game/api/services/gameStatePublish"
import type { GameApiRedisClient } from "@/game/api/redis/client"
import {
  executeGameScript,
  LEVEL_TWO_SCRIPT_ERROR_STATUSES,
} from "@/game/api/redis/scripts/execute"
import { levelTwoDecoratorScript } from "@/game/api/redis/scripts/levelTwoDecorator"
import { redisKeys } from "@/game/api/redis/redisKeys"
import { LevelTwoDecoratorService } from "@/game/api/services/levelTwoDecorator"
import { ApiErrorCode } from "@/contracts/game/api/data/error"
import {
  LevelTwoDecoratorActionType,
  LevelTwoOrnamentKind,
} from "@/contracts/game/api/data/levelTwo"

vi.mock("@/game/api/redis/scripts/execute", () => ({
  executeGameScript: vi.fn(),
  LEVEL_TWO_SCRIPT_ERROR_STATUSES: {
    PLAYER_NOT_ASSIGNED: 403,
    INVALID_GAME_STATE: 409,
  },
}))

describe("LevelTwoDecoratorService", () => {
  const TEST_FIXTURES = {
    gameId: "game123",
    player: { gameId: "game123", playerId: "bob" },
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

  describe("when an ornament is dropped", () => {
    let response: Awaited<ReturnType<LevelTwoDecoratorService["execute"]>>

    beforeEach(async () => {
      vi.mocked(executeGameScript).mockResolvedValue([
        "drop",
        '[{"dropId":"drop-1","kind":"expensive","targetX":50,"points":25,"startedAt":"2026-12-13T21:00:00.000Z"}]',
        "25",
        "35",
      ])
      response = await new LevelTwoDecoratorService(client, {
        execute: publishExecute,
      }).execute({
        gameId: TEST_FIXTURES.gameId,
        player: TEST_FIXTURES.player,
        body: {
          action: LevelTwoDecoratorActionType.DROP,
          kind: LevelTwoOrnamentKind.EXPENSIVE,
          targetX: 50,
        },
        logger: TEST_FIXTURES.logger,
      })
    })

    it("parses the active drop and authoritative scores", () => {
      expect(response).toMatchObject({
        action: "drop",
        levelTwoPoints: 25,
        teamScore: 35,
      })
      expect(response.activeDrops).toHaveLength(1)
    })

    it("dispatches the decorator script with drop arguments", () => {
      expect(executeGameScript).toHaveBeenCalledWith(
        client,
        levelTwoDecoratorScript,
        [
          redisKeys.game("game123"),
          redisKeys.gamePlayer("game123", "bob"),
          redisKeys.players("game123"),
          redisKeys.teams("game123"),
          redisKeys.levelTwo("game123"),
        ],
        ["bob", "drop", "expensive", "50", ""],
        LEVEL_TWO_SCRIPT_ERROR_STATUSES
      )
      expect(publishExecute).toHaveBeenCalledOnce()
    })
  })

  describe("when an ornament lands", () => {
    let response: Awaited<ReturnType<LevelTwoDecoratorService["execute"]>>

    beforeEach(async () => {
      vi.mocked(executeGameScript).mockResolvedValue([
        "land",
        "[]",
        "1",
        "10",
        "10",
        "20",
      ])
      response = await new LevelTwoDecoratorService(client, {
        execute: publishExecute,
      }).execute({
        gameId: TEST_FIXTURES.gameId,
        player: TEST_FIXTURES.player,
        body: {
          action: LevelTwoDecoratorActionType.LAND,
          dropId: "drop-1",
          landedAtX: 50,
        },
        logger: TEST_FIXTURES.logger,
      })
    })

    it("parses the successful land award", () => {
      expect(response).toEqual({
        action: "land",
        activeDrops: [],
        landed: true,
        award: 10,
        levelTwoPoints: 10,
        teamScore: 20,
      })
    })
  })

  describe("when the round expires", () => {
    it("maps ROUND_EXPIRED to the route error", async () => {
      vi.mocked(executeGameScript).mockResolvedValue(["ROUND_EXPIRED"])
      await expect(
        new LevelTwoDecoratorService(client, {
          execute: publishExecute,
        }).execute({
          gameId: TEST_FIXTURES.gameId,
          player: TEST_FIXTURES.player,
          body: { action: LevelTwoDecoratorActionType.LAND, dropId: "drop-1" },
          logger: TEST_FIXTURES.logger,
        })
      ).rejects.toMatchObject({
        error: ApiErrorCode.ROUND_EXPIRED,
        statusCode: 410,
      })
    })
  })
})
