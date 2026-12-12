import { beforeEach, describe, expect, it, vi } from "vitest"
import type { GameReadResponse } from "@/contracts/game/api/data/game"
import { ApiErrorCode } from "@/contracts/game/api/data"
import { GameState } from "@/game/api/redis/state"
import { GameReadService } from "@/game/api/services/gameRead"

vi.mock("@/game/api/redis/state", () => ({
  GameState: class {
    async read(): Promise<GameReadResponse | null> {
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

  const logger = { info: vi.fn() }

  beforeEach(() => {
    vi.restoreAllMocks()
  })

  describe("when the game snapshot exists", () => {
    let result: GameReadResponse | null

    beforeEach(async () => {
      vi.spyOn(GameState.prototype, "read").mockResolvedValue(
        TEST_FIXTURES.snapshot
      )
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
    })
  })

  describe("when the game snapshot is missing", () => {
    let error: unknown

    beforeEach(async () => {
      vi.spyOn(GameState.prototype, "read").mockResolvedValue(null)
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
})
