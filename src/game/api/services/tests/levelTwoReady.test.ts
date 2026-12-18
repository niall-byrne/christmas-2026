// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest"
import { ApiErrorCode } from "@/contracts/game/api/data/error"
import type { GameStatePublishInput } from "@/game/api/services/gameStatePublish"
import type { GameApiRedisClient } from "@/game/api/redis/client"
import {
  executeGameScript,
  LEVEL_TWO_SCRIPT_ERROR_STATUSES,
} from "@/game/api/redis/scripts/execute"
import { levelTwoSetReadyScript } from "@/game/api/redis/scripts/levelTwoSetReady"
import { redisKeys } from "@/game/api/redis/redisKeys"
import { LevelTwoReadyService } from "@/game/api/services/levelTwoReady"

vi.mock("@/game/api/redis/scripts/execute", () => ({
  executeGameScript: vi.fn(),
  LEVEL_TWO_SCRIPT_ERROR_STATUSES: {
    PLAYER_NOT_ASSIGNED: 403,
    INVALID_GAME_STATE: 409,
  },
}))

describe("LevelTwoReadyService", () => {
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

  describe("when readiness is committed without starting the countdown", () => {
    it("returns the caller's committed readiness", async () => {
      vi.mocked(executeGameScript).mockResolvedValue([
        "level_instructions",
        "",
        "",
        "",
        '["alice=1","bob=0"]',
        "{}",
      ])

      const response = await new LevelTwoReadyService(client, {
        execute: publishExecute,
      }).execute({
        gameId: TEST_FIXTURES.gameId,
        player: TEST_FIXTURES.player,
        ready: true,
        logger: TEST_FIXTURES.logger,
      })

      expect(response.ready).toBe(true)
      expect(response.readinessByPlayerId).toEqual({ alice: true, bob: false })
    })
  })

  describe("when the final player confirms ready", () => {
    let response: Awaited<ReturnType<LevelTwoReadyService["execute"]>>

    beforeEach(async () => {
      vi.mocked(executeGameScript).mockResolvedValue([
        "level_in_progress",
        "2026-12-13T21:00:00.000Z",
        "2026-12-13T21:02:00.000Z",
        "",
        '["alice=0","bob=0"]',
        "{}",
      ])
      response = await new LevelTwoReadyService(client, {
        execute: publishExecute,
      }).execute({
        gameId: TEST_FIXTURES.gameId,
        player: TEST_FIXTURES.player,
        ready: true,
        logger: TEST_FIXTURES.logger,
      })
    })

    it("returns committed readiness cleared by the countdown", () => {
      expect(response).toMatchObject({
        roundStatus: "level_in_progress",
        ready: false,
        roundStartedAt: "2026-12-13T21:00:00.000Z",
        roundEndsAt: "2026-12-13T21:02:00.000Z",
        readinessByPlayerId: { alice: false, bob: false },
      })
    })

    it("dispatches the ready script and publishes state", () => {
      expect(executeGameScript).toHaveBeenCalledWith(
        client,
        levelTwoSetReadyScript,
        [
          redisKeys.game("game123"),
          redisKeys.gamePlayer("game123", "alice"),
          redisKeys.players("game123"),
          redisKeys.teams("game123"),
          redisKeys.levelTwo("game123"),
          redisKeys.levelTwoReady("game123"),
        ],
        ["alice", "1"],
        LEVEL_TWO_SCRIPT_ERROR_STATUSES
      )
      expect(publishExecute).toHaveBeenCalledOnce()
    })
  })

  describe("when the countdown deadline has passed", () => {
    let response: Awaited<ReturnType<LevelTwoReadyService["execute"]>>

    beforeEach(async () => {
      vi.mocked(executeGameScript).mockResolvedValue([
        "level_in_progress",
        "2026-12-13T21:00:15.000Z",
        "2026-12-13T21:02:15.000Z",
        "",
        '["alice=0","bob=0"]',
        "{}",
        "1",
      ])
      response = await new LevelTwoReadyService(client, {
        execute: publishExecute,
      }).execute({
        gameId: TEST_FIXTURES.gameId,
        player: TEST_FIXTURES.player,
        ready: true,
        logger: TEST_FIXTURES.logger,
      })
    })

    it("dispatches POST readiness and publishes the promoted active snapshot", () => {
      expect(executeGameScript).toHaveBeenCalledWith(
        client,
        levelTwoSetReadyScript,
        [
          redisKeys.game(TEST_FIXTURES.gameId),
          redisKeys.gamePlayer(
            TEST_FIXTURES.gameId,
            TEST_FIXTURES.player.playerId
          ),
          redisKeys.players(TEST_FIXTURES.gameId),
          redisKeys.teams(TEST_FIXTURES.gameId),
          redisKeys.levelTwo(TEST_FIXTURES.gameId),
          redisKeys.levelTwoReady(TEST_FIXTURES.gameId),
        ],
        [TEST_FIXTURES.player.playerId, "1"],
        LEVEL_TWO_SCRIPT_ERROR_STATUSES
      )
      expect(response).toMatchObject({
        roundStatus: "level_in_progress",
        ready: false,
        readinessByPlayerId: { alice: false, bob: false },
        roundStartedAt: "2026-12-13T21:00:15.000Z",
        roundEndsAt: "2026-12-13T21:02:15.000Z",
      })
      expect(publishExecute).toHaveBeenCalledOnce()
    })
  })

  describe("when DELETE is the first request after countdown expiry", () => {
    it("publishes the promotion before returning ROUND_INACTIVE", async () => {
      vi.mocked(executeGameScript).mockResolvedValue([
        ApiErrorCode.ROUND_INACTIVE,
      ])

      const request = new LevelTwoReadyService(client, {
        execute: publishExecute,
      }).execute({
        gameId: TEST_FIXTURES.gameId,
        player: TEST_FIXTURES.player,
        ready: false,
        logger: TEST_FIXTURES.logger,
      })

      await expect(request).rejects.toMatchObject({
        error: ApiErrorCode.ROUND_INACTIVE,
        statusCode: 410,
      })
      expect(executeGameScript).toHaveBeenCalledWith(
        client,
        levelTwoSetReadyScript,
        [
          redisKeys.game(TEST_FIXTURES.gameId),
          redisKeys.gamePlayer(
            TEST_FIXTURES.gameId,
            TEST_FIXTURES.player.playerId
          ),
          redisKeys.players(TEST_FIXTURES.gameId),
          redisKeys.teams(TEST_FIXTURES.gameId),
          redisKeys.levelTwo(TEST_FIXTURES.gameId),
          redisKeys.levelTwoReady(TEST_FIXTURES.gameId),
        ],
        [TEST_FIXTURES.player.playerId, "0"],
        LEVEL_TWO_SCRIPT_ERROR_STATUSES
      )
      expect(publishExecute).toHaveBeenCalledWith({
        gameId: TEST_FIXTURES.gameId,
        logger: TEST_FIXTURES.logger,
        result: [ApiErrorCode.ROUND_INACTIVE],
      })
    })
  })

  describe("when readiness is cancelled", () => {
    let response: Awaited<ReturnType<LevelTwoReadyService["execute"]>>

    beforeEach(async () => {
      vi.mocked(executeGameScript).mockResolvedValue([
        "NO_OP",
        "level_instructions",
        "",
        "",
        "",
        '["alice=0"]',
        "{}",
      ])
      response = await new LevelTwoReadyService(client, {
        execute: publishExecute,
      }).execute({
        gameId: TEST_FIXTURES.gameId,
        player: TEST_FIXTURES.player,
        ready: false,
        logger: TEST_FIXTURES.logger,
      })
    })

    it("projects the NO_OP result back to the instructions snapshot", () => {
      expect(response).toMatchObject({
        roundStatus: "level_instructions",
        ready: false,
        readinessByPlayerId: { alice: false },
      })
    })
  })
})
