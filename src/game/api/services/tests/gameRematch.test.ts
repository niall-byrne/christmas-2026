// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from "vitest"
import type { GameReadResponse } from "@/contracts/game/api/data/game"
import { ApiErrorCode, GAME_LOBBY_LEVEL } from "@/contracts/game/api/data"
import { ApiRouteError } from "@/game/api/error/endpoint"
import { GameRematchService } from "@/game/api/services/gameRematch"

const readExecute = vi.hoisted(() => vi.fn())
const createExecute = vi.hoisted(() => vi.fn())
const publishExecute = vi.hoisted(() => vi.fn())

vi.mock("@/game/api/services/gameRead", () => ({
  GameReadService: class {
    execute = readExecute
  },
}))
vi.mock("@/game/api/services/gameCreate", () => ({
  GameCreateService: class {
    execute = createExecute
  },
}))
vi.mock("@/game/api/services/gameStatePublish", () => ({
  GameStatePublishService: class {
    execute = publishExecute
  },
}))

describe("GameRematchService", () => {
  const TEST_FIXTURES = {
    oldGameId: "a".repeat(24),
    newGameId: "b".repeat(24),
    password: "new-password",
    requestHeaders: new Headers(),
  } as const

  const completedSnapshot = {
    teams: [],
    players: [],
    lobby: { readinessByPlayerId: {} },
    levels: { 1: {} as never, 2: {} as never },
    game: {
      gameId: TEST_FIXTURES.oldGameId,
      name: "Winter Game",
      revision: 10,
      createdAt: "2026-12-12T18:00:00.000Z",
      currentLevel: 3,
      recipients: ["Alice"],
      completion: {
        bonusCard: "Golden Star",
        cards: [{ recipient: "Alice", identifier: "card-1" }],
        teamStandings: [],
        bonusCardWinner: { teamIds: [] },
      },
    },
  } satisfies GameReadResponse

  const logger = { info: vi.fn(), warn: vi.fn() }

  beforeEach(() => {
    vi.restoreAllMocks()
    readExecute.mockReset()
    createExecute.mockReset()
    publishExecute.mockReset()
  })

  describe("when the completed game already has a rematch", () => {
    let result: Awaited<ReturnType<GameRematchService["execute"]>>

    beforeEach(async () => {
      readExecute.mockResolvedValue({
        ...completedSnapshot,
        game: {
          ...completedSnapshot.game,
          completion: {
            ...completedSnapshot.game.completion,
            rematch: {
              gameId: TEST_FIXTURES.newGameId,
              password: "old-password",
            },
          },
        },
      })
      result = await new GameRematchService({
        eval: vi.fn(),
        hincrby: vi.fn().mockResolvedValue(11),
      } as never).execute({
        gameId: TEST_FIXTURES.oldGameId,
        password: TEST_FIXTURES.password,
        requestHeaders: TEST_FIXTURES.requestHeaders,
        logger,
      })
    })

    it("returns the existing rematch and republishes it to every player", () => {
      expect(result).toEqual({
        gameId: TEST_FIXTURES.newGameId,
        name: "Winter Game",
        level: GAME_LOBBY_LEVEL,
      })
      expect(createExecute).not.toHaveBeenCalled()
      expect(publishExecute).toHaveBeenCalledOnce()
    })
  })

  describe("when a new rematch is created and associated", () => {
    let result: Awaited<ReturnType<GameRematchService["execute"]>>
    let rematchSnapshot: GameReadResponse
    let evalMock: ReturnType<typeof vi.fn>

    beforeEach(async () => {
      rematchSnapshot = {
        ...completedSnapshot,
        game: {
          ...completedSnapshot.game,
          revision: 11,
          completion: {
            ...completedSnapshot.game.completion,
            rematch: {
              gameId: TEST_FIXTURES.newGameId,
              password: TEST_FIXTURES.password,
            },
          },
        },
      }
      readExecute
        .mockResolvedValueOnce(completedSnapshot)
        .mockResolvedValueOnce(rematchSnapshot)
      createExecute.mockResolvedValue({
        gameId: TEST_FIXTURES.newGameId,
        name: "Winter Game",
        level: GAME_LOBBY_LEVEL,
      })
      evalMock = vi.fn().mockResolvedValueOnce([1]).mockResolvedValueOnce([1])
      result = await new GameRematchService({
        eval: evalMock,
      } as never).execute({
        gameId: TEST_FIXTURES.oldGameId,
        password: TEST_FIXTURES.password,
        requestHeaders: TEST_FIXTURES.requestHeaders,
        logger,
      })
    })

    it("creates the lobby from the completed game configuration", () => {
      expect(createExecute).toHaveBeenCalledWith({
        name: "Winter Game",
        password: TEST_FIXTURES.password,
        bonusCard: "Golden Star",
        cards: [{ recipient: "Alice", identifier: "card-1" }],
        requestHeaders: TEST_FIXTURES.requestHeaders,
      })
    })

    it("stores the rematch reference on the original game", () => {
      expect(evalMock).toHaveBeenCalledTimes(2)
      expect(evalMock.mock.calls[1][3]).toBe(TEST_FIXTURES.newGameId)
      expect(evalMock.mock.calls[1][4]).toBe(TEST_FIXTURES.password)
    })

    it("publishes the associated rematch snapshot and returns the lobby", () => {
      expect(publishExecute).toHaveBeenCalledWith({
        gameId: TEST_FIXTURES.oldGameId,
        logger,
        snapshot: rematchSnapshot,
      })
      expect(result).toEqual({
        gameId: TEST_FIXTURES.newGameId,
        name: "Winter Game",
        level: GAME_LOBBY_LEVEL,
      })
    })
  })

  describe("when another rematch request is already reserving the game", () => {
    let result: Awaited<ReturnType<GameRematchService["execute"]>>

    beforeEach(async () => {
      readExecute
        .mockResolvedValueOnce(completedSnapshot)
        .mockResolvedValueOnce({
          ...completedSnapshot,
          game: {
            ...completedSnapshot.game,
            revision: 11,
            completion: {
              ...completedSnapshot.game.completion,
              rematch: {
                gameId: TEST_FIXTURES.newGameId,
                password: "shared-password",
              },
            },
          },
        })

      result = await new GameRematchService({
        eval: vi.fn().mockResolvedValue([3]),
      } as never).execute({
        gameId: TEST_FIXTURES.oldGameId,
        password: TEST_FIXTURES.password,
        requestHeaders: TEST_FIXTURES.requestHeaders,
        logger,
      })
    })

    it("returns the concurrently associated rematch without creating another game", () => {
      expect(result).toEqual({
        gameId: TEST_FIXTURES.newGameId,
        name: "Winter Game",
        level: GAME_LOBBY_LEVEL,
      })
      expect(createExecute).not.toHaveBeenCalled()
      expect(publishExecute).not.toHaveBeenCalled()
    })
  })

  describe("when new game creation fails", () => {
    let rejection: unknown

    beforeEach(async () => {
      readExecute.mockResolvedValue(completedSnapshot)
      createExecute.mockRejectedValue(new Error("create failed"))
      try {
        await new GameRematchService({
          eval: vi.fn().mockResolvedValue([1]),
        } as never).execute({
          gameId: TEST_FIXTURES.oldGameId,
          password: TEST_FIXTURES.password,
          requestHeaders: TEST_FIXTURES.requestHeaders,
          logger,
        })
      } catch (caught) {
        rejection = caught
      }
    })

    it("returns the creation error and publishes no rematch snapshot", () => {
      expect(rejection).toBeInstanceOf(Error)
      expect(publishExecute).not.toHaveBeenCalled()
    })
  })

  describe("when the old game disappears during rematch association", () => {
    let rejection: unknown

    beforeEach(async () => {
      readExecute.mockResolvedValue(completedSnapshot)
      createExecute.mockResolvedValue({
        gameId: TEST_FIXTURES.newGameId,
        name: "Winter Game",
        level: GAME_LOBBY_LEVEL,
      })
      try {
        await new GameRematchService({
          eval: vi.fn().mockResolvedValueOnce([1]).mockResolvedValueOnce([0]),
        } as never).execute({
          gameId: TEST_FIXTURES.oldGameId,
          password: TEST_FIXTURES.password,
          requestHeaders: TEST_FIXTURES.requestHeaders,
          logger,
        })
      } catch (caught) {
        rejection = caught
      }
    })

    it("rejects success instead of returning an unassociated rematch", () => {
      expect(rejection).toBeInstanceOf(ApiRouteError)
      expect((rejection as ApiRouteError).error).toBe(
        ApiErrorCode.GAME_NOT_FOUND
      )
      expect(publishExecute).not.toHaveBeenCalled()
    })
  })

  describe("when the game is not complete", () => {
    let rejection: unknown

    beforeEach(async () => {
      readExecute.mockResolvedValue({
        ...completedSnapshot,
        game: { ...completedSnapshot.game, currentLevel: 1 },
      })
      try {
        await new GameRematchService({ eval: vi.fn() } as never).execute({
          gameId: TEST_FIXTURES.oldGameId,
          password: TEST_FIXTURES.password,
          requestHeaders: TEST_FIXTURES.requestHeaders,
          logger,
        })
      } catch (caught) {
        rejection = caught
      }
    })

    it("rejects the rematch request", () => {
      expect(rejection).toBeInstanceOf(ApiRouteError)
      expect((rejection as ApiRouteError).error).toBe(
        ApiErrorCode.ROUND_INACTIVE
      )
      expect(createExecute).not.toHaveBeenCalled()
    })
  })
})
