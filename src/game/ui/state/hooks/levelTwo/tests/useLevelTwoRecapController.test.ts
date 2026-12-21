import { cleanup, renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import type { GameReadResponse } from "@/contracts/game/api/data/game"
import type { LobbyIdentity } from "@/game/ui/state/hooks/lobby/useLobbyController"
import {
  LevelTwoDogStatus,
  LevelTwoTreeMode,
} from "@/contracts/game/api/data/levelTwo"
import { useLevelTwoRecapController } from "@/game/ui/state/hooks/levelTwo/useLevelTwoRecapController"

describe("useLevelTwoRecapController", () => {
  const TEST_FIXTURES = {
    identity: {
      playerId: "alice",
      name: "Alice",
      teamId: "team-a",
    } as LobbyIdentity,
  } as const

  let state: ReturnType<typeof useLevelTwoRecapController>

  beforeEach(() => {
    const snapshot: GameReadResponse = {
      game: {
        gameId: "game-1",
        name: "Game",
        revision: 5,
        createdAt: "2026-01-01T00:00:00.000Z",
        currentLevel: 3,
        recipients: [],
        completion: {
          bonusCard: "Gold Crown",
          cards: [],
          teamStandings: [
            {
              teamId: "team-a",
              name: "Team A",
              color: "red",
              score: 80,
              rank: 1,
              isWinner: true,
            },
          ],
          bonusCardWinner: { teamIds: ["team-a"] },
        },
      },
      teams: [{ teamId: "team-a", name: "Team A", color: "red", score: 80 }],
      players: [
        { playerId: "alice", name: "Alice", teamId: "team-a" },
        { playerId: "bob", name: "Bob", teamId: "team-a" },
      ],
      lobby: { readinessByPlayerId: { alice: false, bob: false } },
      levels: {
        1: {
          roundStatus: "level_complete",
          roundStartedAt: "2026-01-01T00:00:00.000Z",
          roundEndsAt: "2026-01-01T00:02:00.000Z",
          completedAt: "2026-01-01T00:02:00.000Z",
          readinessByPlayerId: { alice: false, bob: false },
          players: {
            alice: {
              activeLyric: null,
              passedQueue: [],
              answeredLyricIds: [],
            },
            bob: {
              activeLyric: null,
              passedQueue: [],
              answeredLyricIds: [],
            },
          },
          passedLyricsByTeamId: { "team-a": [] },
          passedAnyByTeamId: { "team-a": false },
          completionBonusAwardedByTeamId: { "team-a": false },
        },
        2: {
          roundStatus: "level_complete",
          roundStartedAt: "2026-01-01T00:00:00.000Z",
          roundEndsAt: "2026-01-01T00:02:00.000Z",
          completedAt: "2026-01-01T00:02:00.000Z",
          readinessByPlayerId: { alice: false, bob: false },
          teamsById: {
            "team-a": {
              planterPlayerId: "alice",
              decoratorPlayerId: "bob",
              levelTwoPoints: 70,
              remainingExpensiveOrnaments: 2,
              lastDropAt: null,
              tree: {
                positionX: 20,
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
          },
        },
      },
    }
    const hook = renderHook(() =>
      useLevelTwoRecapController({ snapshot, identity: TEST_FIXTURES.identity })
    )
    state = hook.result.current
  })

  afterEach(cleanup)

  it("derives team score and Level Two team state", () => {
    expect(state.team?.score).toBe(80)
    expect(state.teamState?.levelTwoPoints).toBe(70)
  })

  it("derives the complete team player list", () => {
    expect(state.teamPlayers.map((player) => player.playerId)).toEqual([
      "alice",
      "bob",
    ])
  })
})
