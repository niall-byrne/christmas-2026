import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { GameReadResponse } from "@/contracts/game/api/data/game"
import { ApiErrorCode } from "@/contracts/game/api/data"
import { GameState } from "@/game/api/redis/state"
import { GameReadService } from "@/game/api/services/gameRead"
import { GameStatePublishService } from "@/game/api/services/gameStatePublish"

vi.mock("@/game/api/redis/state", () => ({
  GameState: class {
    async readWithMetadata(): Promise<{
      snapshot: GameReadResponse
      roundExpired: boolean
      countdownStarted: boolean
    } | null> {
      return null
    }
  },
}))

describe("GameReadService", () => {
  const TEST_FIXTURES = {
    gameId: "test-game-id",
    snapshot: {
      game: {
        gameId: "test-game-id",
        name: "Winter Game",
        currentLevel: 0,
        revision: 1,
        createdAt: "2026-12-01T00:00:00.000Z",
        recipients: [],
      },
      teams: [],
      players: [],
      lobby: { readinessByPlayerId: {} },
      levels: {},
    } satisfies GameReadResponse,
  }

  const logger = { info: vi.fn(), warn: vi.fn() }

  beforeEach(() => {
    vi.restoreAllMocks()
    vi.clearAllMocks()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  describe("when the game snapshot exists", () => {
    let result: GameReadResponse | null

    beforeEach(async () => {
      vi.spyOn(GameState.prototype, "readWithMetadata").mockResolvedValue({
        snapshot: TEST_FIXTURES.snapshot,
        roundExpired: false,
        countdownStarted: false,
      })
      vi.spyOn(GameStatePublishService.prototype, "execute")
      result = await new GameReadService().execute({
        gameId: TEST_FIXTURES.gameId,
        logger,
      })
    })

    it("returns the snapshot and logs the loaded game", () => {
      expect(result).toEqual(TEST_FIXTURES.snapshot)
      expect(logger.info).toHaveBeenCalledWith("Loaded game snapshot", {
        id: { gameId: TEST_FIXTURES.gameId },
      })
      expect(GameStatePublishService.prototype.execute).not.toHaveBeenCalled()
    })
  })

  describe("when the game snapshot is missing", () => {
    let error: unknown

    beforeEach(async () => {
      vi.spyOn(GameState.prototype, "readWithMetadata").mockResolvedValue(null)
      error = await new GameReadService()
        .execute({ gameId: TEST_FIXTURES.gameId, logger })
        .catch((caught) => caught)
    })

    it("returns a game not found error", () => {
      expect(error).toMatchObject({
        error: ApiErrorCode.GAME_NOT_FOUND,
        statusCode: 404,
      })
      expect(logger.info).not.toHaveBeenCalled()
    })
  })

  describe("when the snapshot read completes the countdown", () => {
    beforeEach(async () => {
      vi.spyOn(GameState.prototype, "readWithMetadata").mockResolvedValue({
        snapshot: TEST_FIXTURES.snapshot,
        roundExpired: false,
        countdownStarted: true,
      })
      vi.spyOn(GameStatePublishService.prototype, "execute").mockResolvedValue()
      await new GameReadService().execute({
        gameId: TEST_FIXTURES.gameId,
        logger,
      })
    })

    it("publishes the promoted active snapshot", () => {
      expect(
        GameStatePublishService.prototype.execute
      ).toHaveBeenCalledExactlyOnceWith({
        gameId: TEST_FIXTURES.gameId,
        logger,
        snapshot: TEST_FIXTURES.snapshot,
      })
    })
  })

  describe("when the snapshot read records round expiry", () => {
    let result: GameReadResponse

    beforeEach(async () => {
      vi.spyOn(GameState.prototype, "readWithMetadata").mockResolvedValue({
        snapshot: TEST_FIXTURES.snapshot,
        roundExpired: true,
        countdownStarted: false,
      })
      vi.spyOn(GameStatePublishService.prototype, "execute").mockResolvedValue()
      result = await new GameReadService().execute({
        gameId: TEST_FIXTURES.gameId,
        logger,
      })
    })

    it("publishes the committed snapshot", () => {
      expect(
        GameStatePublishService.prototype.execute
      ).toHaveBeenCalledExactlyOnceWith({
        gameId: TEST_FIXTURES.gameId,
        logger,
        snapshot: TEST_FIXTURES.snapshot,
      })
    })

    it("logs the expiry transition", () => {
      expect(logger.info).toHaveBeenCalledWith(
        "Game round expired during snapshot read",
        { id: { gameId: TEST_FIXTURES.gameId } }
      )
    })

    it("returns the same snapshot", () => {
      expect(result).toEqual(TEST_FIXTURES.snapshot)
    })
  })
})
