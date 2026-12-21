import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { GameReadResponse } from "@/contracts/game/api/data/game"
import { gameClientState } from "@/game/ui/state/clientState"
import { GameReadResponseSchema } from "@/schemas/game/api/data/game"
import {
  LevelTwoDogStatus,
  LevelTwoTreeMode,
} from "@/contracts/game/api/data/levelTwo"

const gameOverMock = vi.hoisted(() => vi.fn())
const gameOverTieMock = vi.hoisted(() => vi.fn())

vi.mock("@/game/ui/sound/gameSoundEventGenerator", () => ({
  gameSoundEvents: {
    gameOver: gameOverMock,
    gameOverTie: gameOverTieMock,
    roundStarted: vi.fn(),
    roundEnded: vi.fn(),
    levelTwoRoleSelected: vi.fn(),
    levelTwoRoleDeselected: vi.fn(),
    levelTwoTreePlanting: vi.fn(),
    levelTwoTreePlanted: vi.fn(),
    levelTwoOrnamentDropped: vi.fn(),
    levelTwoOrnamentLanded: vi.fn(),
    levelTwoOrnamentMissed: vi.fn(),
    levelTwoDogTackled: vi.fn(),
    levelTwoTackleLockEnded: vi.fn(),
    levelTwoDogChasing: vi.fn(),
    levelTwoDogRetreating: vi.fn(),
    levelTwoDogHidden: vi.fn(),
    passed: vi.fn(),
    bonus: vi.fn(),
    messageReceived: vi.fn(),
  },
}))

describe("Level Three completion sound transitions", () => {
  const TEST_FIXTURES = {
    gameId: "a1b2c3d4e5f6g7h8i9j0k1l2",
    teamOneId: "a9b8c7d6e5f4g3h2i1j0k9l8",
    teamTwoId: "b9c8d7e6f5g4h3i2j1k0l9m8",
    playerOneId: "c9d8e7f6g5h4i3j2k1l0m9n8",
    playerTwoId: "d2c3d4e5f6g7h8i9j0k1l2m3",
  } as const

  function activeSnapshot(revision: number): GameReadResponse {
    return {
      game: {
        gameId: TEST_FIXTURES.gameId,
        name: "Game",
        revision,
        createdAt: "2026-12-12T18:00:00.000Z",
        currentLevel: 0,
        recipients: [],
      },
      teams: [],
      players: [],
      lobby: { readinessByPlayerId: {} },
      levels: {},
    }
  }

  function completedSnapshot(
    revision: number,
    winnerTeamIds: string[]
  ): GameReadResponse {
    const playerIds = winnerTeamIds.map((_, index) =>
      index === 0 ? TEST_FIXTURES.playerOneId : TEST_FIXTURES.playerTwoId
    )

    return {
      game: {
        gameId: TEST_FIXTURES.gameId,
        name: "Game",
        revision,
        createdAt: "2026-12-12T18:00:00.000Z",
        currentLevel: 3,
        recipients: [],
        completion: {
          bonusCard: "Crown",
          cards: [],
          teamStandings: winnerTeamIds.map((teamId, index) => ({
            teamId,
            name: `Team ${index + 1}`,
            color: "#991b1b",
            score: 10,
            rank: 1,
            isWinner: true,
          })),
          bonusCardWinner: { teamIds: winnerTeamIds },
        },
      },
      teams: winnerTeamIds.map((teamId, index) => ({
        teamId,
        name: `Team ${index + 1}`,
        color: "#991b1b",
        score: 10,
      })),
      players: winnerTeamIds.map((teamId, index) => ({
        playerId:
          index === 0 ? TEST_FIXTURES.playerOneId : TEST_FIXTURES.playerTwoId,
        name: `Player ${index + 1}`,
        teamId,
      })),
      lobby: {
        readinessByPlayerId: Object.fromEntries(
          winnerTeamIds.map((_, index) => [
            index === 0 ? TEST_FIXTURES.playerOneId : TEST_FIXTURES.playerTwoId,
            false,
          ])
        ),
      },
      levels: {
        1: {
          roundStatus: "level_complete",
          roundStartedAt: "2026-12-12T19:00:00.000Z",
          roundEndsAt: "2026-12-12T19:02:00.000Z",
          completedAt: "2026-12-12T19:02:00.000Z",
          readinessByPlayerId: Object.fromEntries(
            playerIds.map((playerId) => [playerId, false])
          ),
          players: Object.fromEntries(
            playerIds.map((playerId) => [
              playerId,
              {
                activeLyric: null,
                passedQueue: [],
                answeredLyricIds: [],
              },
            ])
          ),
          passedLyricsByTeamId: Object.fromEntries(
            winnerTeamIds.map((teamId) => [teamId, []])
          ),
          passedAnyByTeamId: Object.fromEntries(
            winnerTeamIds.map((teamId) => [teamId, false])
          ),
          completionBonusAwardedByTeamId: Object.fromEntries(
            winnerTeamIds.map((teamId) => [teamId, false])
          ),
        },
        2: {
          roundStatus: "level_complete",
          roundStartedAt: "2026-12-12T20:00:00.000Z",
          roundEndsAt: "2026-12-12T20:02:00.000Z",
          completedAt: "2026-12-12T20:02:00.000Z",
          readinessByPlayerId: Object.fromEntries(
            playerIds.map((playerId) => [playerId, false])
          ),
          teamsById: Object.fromEntries(
            winnerTeamIds.map((teamId) => [
              teamId,
              {
                planterPlayerId: TEST_FIXTURES.playerOneId,
                decoratorPlayerId: TEST_FIXTURES.playerTwoId,
                levelTwoPoints: 0,
                remainingExpensiveOrnaments: 4,
                lastDropAt: null,
                tree: {
                  positionX: 0,
                  mode: LevelTwoTreeMode.IDLE,
                  plantReadyAt: null,
                  stationarySince: null,
                  tackledUntil: null,
                  lastMovedAt: null,
                  lastUpdatedAt: null,
                },
                dog: {
                  status: LevelTwoDogStatus.HIDDEN,
                  positionX: 100,
                  spawnedAt: null,
                  lastUpdatedAt: null,
                },
                hungOrnaments: [],
                activeDrops: [],
              },
            ])
          ),
        },
      },
    }
  }

  beforeEach(() => {
    gameClientState.clearSnapshot(TEST_FIXTURES.gameId)
  })

  afterEach(() => {
    gameClientState.clearSnapshot(TEST_FIXTURES.gameId)
    gameOverMock.mockReset()
    gameOverTieMock.mockReset()
  })

  it("publishes gameOver once on entering Level Three", () => {
    expect(gameClientState.applySnapshot(activeSnapshot(1))).toBe("applied")
    const completed = completedSnapshot(2, [TEST_FIXTURES.teamOneId])
    const parsed = GameReadResponseSchema.safeParse(completed)
    expect(
      parsed.success,
      parsed.success
        ? ""
        : parsed.error.issues
            .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
            .join("; ")
    ).toBe(true)
    expect(gameClientState.applySnapshot(completed)).toBe("applied")
    gameClientState.applySnapshot(
      completedSnapshot(3, [TEST_FIXTURES.teamOneId])
    )

    expect(gameOverMock).toHaveBeenCalledOnce()
    expect(gameOverMock).toHaveBeenCalledWith(TEST_FIXTURES.gameId)
  })

  it("publishes gameOverTie on the same tied transition", () => {
    expect(gameClientState.applySnapshot(activeSnapshot(1))).toBe("applied")
    const completed = completedSnapshot(2, [
      TEST_FIXTURES.teamOneId,
      TEST_FIXTURES.teamTwoId,
    ])
    const parsed = GameReadResponseSchema.safeParse(completed)
    expect(
      parsed.success,
      parsed.success
        ? ""
        : parsed.error.issues
            .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
            .join("; ")
    ).toBe(true)
    expect(gameClientState.applySnapshot(completed)).toBe("applied")

    expect(gameOverMock).toHaveBeenCalledWith(TEST_FIXTURES.gameId)
    expect(gameOverTieMock).toHaveBeenCalledOnce()
    expect(gameOverTieMock).toHaveBeenCalledWith(TEST_FIXTURES.gameId)
  })
})
