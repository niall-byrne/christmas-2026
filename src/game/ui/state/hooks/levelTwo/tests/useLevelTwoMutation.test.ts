import { act, cleanup, renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { GameReadResponse } from "@/contracts/game/api/data/game"
import {
  LevelTwoDogStatus,
  LevelTwoTreeMode,
} from "@/contracts/game/api/data/levelTwo"
import { gameClientState } from "@/game/ui/state/clientState"
import { useLevelTwoMutation } from "@/game/ui/state/hooks/levelTwo/useLevelTwoMutation"

describe("useLevelTwoMutation", () => {
  const TEST_FIXTURES = {
    gameId: "a1b2c3d4e5f6g7h8i9j0k1l2",
    teamId: "b9c8d7e6f5g4h3i2j1k0l9m8",
    playerId: "aaaaaaaaaaaaaaaaaaaaaaaa",
  } as const

  function snapshot(): GameReadResponse {
    return {
      game: {
        gameId: TEST_FIXTURES.gameId,
        name: "Level Two",
        revision: 1,
        createdAt: "2026-12-12T12:00:00.000Z",
        currentLevel: 2,
        recipients: [],
      },
      teams: [
        {
          teamId: TEST_FIXTURES.teamId,
          name: "Team A",
          color: "red",
          score: 0,
        },
      ],
      players: [
        {
          playerId: TEST_FIXTURES.playerId,
          name: "Alice",
          teamId: TEST_FIXTURES.teamId,
        },
      ],
      lobby: { readinessByPlayerId: { [TEST_FIXTURES.playerId]: false } },
      levels: {
        2: {
          roundStatus: "level_instructions",
          roundStartedAt: null,
          roundEndsAt: null,
          completedAt: null,
          readinessByPlayerId: { [TEST_FIXTURES.playerId]: false },
          teamsById: {
            [TEST_FIXTURES.teamId]: {
              planterPlayerId: TEST_FIXTURES.playerId,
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
    gameClientState.clearSnapshot(TEST_FIXTURES.gameId)
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  describe("when a mutation succeeds", () => {
    let fetchMock: ReturnType<typeof vi.fn>

    beforeEach(async () => {
      fetchMock = vi.fn().mockImplementation(async (input: string) => {
        if (input.includes("/levels/2/ready")) {
          return new Response(JSON.stringify({ ok: true }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          })
        }
        return new Response(JSON.stringify(snapshot()), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })
      })
      vi.stubGlobal("fetch", fetchMock)
      const hook = renderHook(() => useLevelTwoMutation(TEST_FIXTURES.gameId))
      await act(async () => {
        await hook.result.current.mutate<unknown>(
          `/api/v1/games/${TEST_FIXTURES.gameId}/levels/2/ready`,
          { method: "POST" }
        )
      })
    })

    it("does not issue a redundant snapshot GET after a successful mutation", () => {
      const snapshotCalls = fetchMock.mock.calls.filter(
        ([input]) => input === `/api/v1/games/${TEST_FIXTURES.gameId}`
      )
      expect(snapshotCalls).toHaveLength(0)
      expect(fetchMock).toHaveBeenCalledWith(
        `/api/v1/games/${TEST_FIXTURES.gameId}/levels/2/ready`,
        { method: "POST" }
      )
    })
  })

  describe.each([
    {
      status: 401,
      terminalError: "unauthorized" as const,
      label: "unauthorized",
    },
    { status: 404, terminalError: "not-found" as const, label: "not found" },
  ])("when a mutation is $label", ({ status, terminalError }) => {
    let terminalState: "unauthorized" | "not-found" | null

    beforeEach(async () => {
      vi.stubGlobal(
        "fetch",
        vi.fn().mockImplementation(
          async () =>
            new Response(JSON.stringify({ message: "Terminal" }), {
              status,
              headers: { "Content-Type": "application/json" },
            })
        )
      )
      const hook = renderHook(() => useLevelTwoMutation(TEST_FIXTURES.gameId))
      await act(async () => {
        await hook.result.current.mutate<unknown>(
          `/api/v1/games/${TEST_FIXTURES.gameId}/levels/2/ready`,
          { method: "POST" }
        )
      })
      terminalState = hook.result.current.terminalError
    })

    it("sets the terminal state", () => {
      expect(terminalState).toBe(terminalError)
    })
  })

  describe("when a mutation is rejected", () => {
    let mutationError: string | null

    beforeEach(async () => {
      vi.stubGlobal(
        "fetch",
        vi.fn().mockImplementation(
          async () =>
            new Response(
              JSON.stringify({ message: "Both roles are required" }),
              {
                status: 409,
                headers: { "Content-Type": "application/json" },
              }
            )
        )
      )
      const hook = renderHook(() => useLevelTwoMutation(TEST_FIXTURES.gameId))
      await act(async () => {
        await hook.result.current.mutate<unknown>(
          `/api/v1/games/${TEST_FIXTURES.gameId}/levels/2/ready`,
          { method: "POST" }
        )
      })
      mutationError = hook.result.current.mutationError
    })

    it("shows the server mutation message", () => {
      expect(mutationError).toBe("Both roles are required")
    })
  })
})
