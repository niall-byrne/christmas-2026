import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { GameReadResponse } from "@/contracts/game/api/data/game"
import type { ApiEndpointLogger } from "@/contracts/game/api/logger"
import { GAME_COMPLETE_LEVEL } from "@/contracts/game/api/data/game"
import {
  InvalidGameStateReason,
  InvalidGameStateError,
} from "@/game/api/error/state"
import { GameState } from "@/game/api/redis/state"
import { gameStateChannel } from "@/game/api/redis/gameStateChannel"
import { GAME_SCRIPT_RESULT } from "@/game/api/redis/scripts/resultCodes"
import { GameStatePublishService } from "@/game/api/services/gameStatePublish"
import { redisBroker } from "@/redis/api/broker"
import { GameEventType } from "@/contracts/game/api/data"

vi.mock("@/game/api/redis/state", () => ({
  GameState: class {
    async read(): Promise<GameReadResponse | null> {
      return null
    }
  },
}))

describe("GameStatePublishService", () => {
  const TEST_FIXTURES = {
    gameId: "test-game-id",
    noOpResult: [GAME_SCRIPT_RESULT.NO_OP] as Array<string | number>,
    mutationResult: [GAME_SCRIPT_RESULT.SUCCESS, "player-id"] as Array<
      string | number
    >,
    snapshot: {
      game: {
        gameId: "test-game-id",
        name: "Test game",
        currentLevel: GAME_COMPLETE_LEVEL,
        revision: 1,
        createdAt: "2026-11-14T00:00:00.000Z",
        recipients: [],
        completion: {
          bonusCard: "Bonus",
          cards: [],
          teamStandings: [],
          bonusCardWinner: { teamIds: [] },
        },
      },
      teams: [],
      players: [],
      lobby: { readinessByPlayerId: {} },
      levels: {},
    } satisfies GameReadResponse,
  }

  const loggerWarn = vi.fn()
  const logger = {
    warn: loggerWarn,
  } satisfies Pick<ApiEndpointLogger, "warn">
  let publishSpy: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    loggerWarn.mockClear()
    vi.restoreAllMocks()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  describe("when a mutation result is a no-op", () => {
    it("skips reading and publishing the game snapshot", async () => {
      const readSpy = vi.spyOn(GameState.prototype, "read")
      const publishSpy = vi.spyOn(redisBroker, "publish")

      await new GameStatePublishService().execute({
        gameId: TEST_FIXTURES.gameId,
        logger,
        result: TEST_FIXTURES.noOpResult,
      })

      expect(readSpy).not.toHaveBeenCalled()
      expect(publishSpy).not.toHaveBeenCalled()
    })
  })

  describe("when a mutation changes game state", () => {
    it("publishes the refreshed snapshot", async () => {
      vi.spyOn(GameState.prototype, "read").mockResolvedValue(
        TEST_FIXTURES.snapshot
      )
      const publishSpy = vi.spyOn(redisBroker, "publish").mockResolvedValue({
        type: GameEventType.STATE_CHANGED,
        data: TEST_FIXTURES.snapshot,
      })

      await new GameStatePublishService().execute({
        gameId: TEST_FIXTURES.gameId,
        logger,
        result: TEST_FIXTURES.mutationResult,
      })

      expect(publishSpy).toHaveBeenCalledWith(
        gameStateChannel(TEST_FIXTURES.gameId),
        {
          type: GameEventType.STATE_CHANGED,
          data: TEST_FIXTURES.snapshot,
        }
      )
    })
  })

  describe("when a committed snapshot is provided", () => {
    let readSpy: ReturnType<typeof vi.spyOn>
    let event: unknown

    beforeEach(async () => {
      readSpy = vi.spyOn(GameState.prototype, "read")
      const publishSpy = vi.spyOn(redisBroker, "publish").mockResolvedValue({
        type: GameEventType.STATE_CHANGED,
        data: TEST_FIXTURES.snapshot,
      })
      await new GameStatePublishService().execute({
        gameId: TEST_FIXTURES.gameId,
        logger,
        snapshot: TEST_FIXTURES.snapshot,
      })
      event = publishSpy.mock.calls[0]
    })

    it("publishes the provided snapshot without a second read", () => {
      expect(readSpy).not.toHaveBeenCalled()
      expect(event).toEqual([
        gameStateChannel(TEST_FIXTURES.gameId),
        { type: GameEventType.STATE_CHANGED, data: TEST_FIXTURES.snapshot },
      ])
    })
  })

  describe("when publication fails after a committed mutation", () => {
    let error: Error

    beforeEach(async () => {
      error = new Error("Redis publish failed")
      vi.spyOn(GameState.prototype, "read").mockResolvedValue(
        TEST_FIXTURES.snapshot
      )
      vi.spyOn(redisBroker, "publish").mockRejectedValue(error)

      await new GameStatePublishService().execute({
        gameId: TEST_FIXTURES.gameId,
        logger,
      })
    })

    it("logs the error without turning the committed mutation into a failure", () => {
      expect(loggerWarn).toHaveBeenCalledWith(
        "Game state event publication failed after commit",
        { id: { gameId: TEST_FIXTURES.gameId }, error }
      )
    })
  })

  describe("when publishing a committed expiry snapshot fails", () => {
    let error: Error

    beforeEach(async () => {
      error = new Error("Redis publish failed")
      vi.spyOn(redisBroker, "publish").mockRejectedValue(error)
      await new GameStatePublishService().execute({
        gameId: TEST_FIXTURES.gameId,
        logger,
        snapshot: TEST_FIXTURES.snapshot,
      })
    })

    it("logs the failure without rejecting the snapshot read", () => {
      expect(loggerWarn).toHaveBeenCalledWith(
        "Game state event publication failed after commit",
        { id: { gameId: TEST_FIXTURES.gameId }, error }
      )
    })
  })

  describe("when the committed game is missing", () => {
    beforeEach(async () => {
      vi.spyOn(GameState.prototype, "read").mockResolvedValue(null)
      publishSpy = vi.spyOn(redisBroker, "publish")

      await new GameStatePublishService().execute({
        gameId: TEST_FIXTURES.gameId,
        logger,
      })
    })

    it("logs an invalid-state error without publishing", () => {
      expect(publishSpy).not.toHaveBeenCalled()
      expect(loggerWarn).toHaveBeenCalledWith(
        "Game state event publication failed after commit",
        {
          id: { gameId: TEST_FIXTURES.gameId },
          error: expect.objectContaining({
            name: new InvalidGameStateError().name,
            message: `Game state validation failed: ${InvalidGameStateReason.COMMITTED_GAME_NOT_FOUND}`,
          }),
        }
      )
    })
  })
})
