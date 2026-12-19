import { cleanup, renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { GameReadResponse } from "@/contracts/game/api/data/game"
import type { LobbyIdentity } from "@/game/ui/state/hooks/lobby/useLobbyController"
import {
  LevelTwoDogStatus,
  LevelTwoTreeMode,
} from "@/contracts/game/api/data/levelTwo"
import { useLevelTwoInstructionsController } from "@/game/ui/state/hooks/levelTwo/useLevelTwoInstructionsController"

describe("useLevelTwoInstructionsController", () => {
  const TEST_FIXTURES = {
    identity: {
      playerId: "alice",
      name: "Alice",
      teamId: "team-a",
    } as LobbyIdentity,
  } as const

  function snapshot(): GameReadResponse {
    return {
      game: {
        gameId: "game-1",
        name: "Game",
        revision: 1,
        createdAt: "2026-01-01T00:00:00.000Z",
        currentLevel: 2,
        recipients: [],
      },
      teams: [{ teamId: "team-a", name: "Team A", color: "red", score: 0 }],
      players: [
        { playerId: "alice", name: "Alice", teamId: "team-a" },
        { playerId: "bob", name: "Bob", teamId: "team-a" },
      ],
      lobby: { readinessByPlayerId: { alice: false, bob: false } },
      levels: {
        2: {
          roundStatus: "level_instructions",
          roundStartedAt: null,
          roundEndsAt: null,
          completedAt: null,
          readinessByPlayerId: { alice: false, bob: false },
          teamsById: {
            "team-a": {
              planterPlayerId: "alice",
              decoratorPlayerId: null,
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
          },
        },
      },
    }
  }

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  describe("when the player owns Planter", () => {
    let state: ReturnType<typeof useLevelTwoInstructionsController>

    beforeEach(() => {
      const snap = snapshot()
      const hook = renderHook(() =>
        useLevelTwoInstructionsController({
          snapshot: snap,
          identity: TEST_FIXTURES.identity,
          levelTwo: snap.levels[2],
          serverOffsetMs: 0,
        })
      )
      state = hook.result.current
    })

    it("derives the current team role names", () => {
      expect(state.planterName).toBe("Alice")
      expect(state.decoratorName).toBeNull()
    })

    it("reports roles incomplete", () => {
      expect(state.rolesReady).toBe(false)
    })
  })

  describe("when all teams have both roles", () => {
    let state: ReturnType<typeof useLevelTwoInstructionsController>

    beforeEach(() => {
      const snap = snapshot()
      const levelTwo = snap.levels[2]
      if (!levelTwo) throw new Error("Missing Level Two snapshot")
      levelTwo.teamsById["team-a"].decoratorPlayerId = "bob"
      const hook = renderHook(() =>
        useLevelTwoInstructionsController({
          snapshot: snap,
          identity: TEST_FIXTURES.identity,
          levelTwo,
          serverOffsetMs: 0,
        })
      )
      state = hook.result.current
    })

    it("reports readiness prerequisites satisfied", () => {
      expect(state.rolesReady).toBe(true)
      expect(state.decoratorName).toBe("Bob")
    })
  })
})
