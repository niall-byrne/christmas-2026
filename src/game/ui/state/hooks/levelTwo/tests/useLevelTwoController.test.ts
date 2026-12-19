import { act, cleanup, renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { GameReadResponse } from "@/contracts/game/api/data/game"
import {
  LevelTwoDecoratorActionType,
  type LevelTwoDecoratorActionRequest,
  LevelTwoDogStatus,
  LevelTwoOrnamentKind,
  LevelTwoPlanterActionType,
  LevelTwoRole,
  LevelTwoTreeMode,
} from "@/contracts/game/api/data/levelTwo"
import { gameClientState } from "@/game/ui/state/clientState"
import { gameSoundEvents } from "@/game/ui/sound/gameSoundEventGenerator"
import { useLevelTwoController } from "@/game/ui/state/hooks/levelTwo/useLevelTwoController"

describe("useLevelTwoController", () => {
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
      lobby: {
        readinessByPlayerId: { [TEST_FIXTURES.playerId]: false },
      },
      levels: {
        2: {
          roundStatus: "level_instructions",
          roundStartedAt: null,
          roundEndsAt: null,
          completedAt: null,
          readinessByPlayerId: {
            [TEST_FIXTURES.playerId]: false,
          },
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

  describe.each([
    {
      label: "ready confirmation",
      action: (controller: ReturnType<typeof useLevelTwoController>) =>
        controller.setReadyForRound(),
      suffix: "/levels/2/ready",
      options: { method: "POST" },
      body: null,
    },
    {
      label: "waiting cancellation",
      action: (controller: ReturnType<typeof useLevelTwoController>) =>
        controller.waitForRound(),
      suffix: "/levels/2/ready",
      options: { method: "DELETE" },
      body: null,
    },
    {
      label: "role selection",
      action: (controller: ReturnType<typeof useLevelTwoController>) =>
        controller.selectRole(LevelTwoRole.PLANTER),
      suffix: "/levels/2/role",
      options: {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: LevelTwoRole.PLANTER }),
      },
      body: null,
    },
    {
      label: "role deselection",
      action: (controller: ReturnType<typeof useLevelTwoController>) =>
        controller.deselectRole(),
      suffix: "/levels/2/role",
      options: { method: "DELETE" },
      body: null,
    },
    {
      label: "planter action",
      action: (controller: ReturnType<typeof useLevelTwoController>) =>
        controller.runPlanterAction({
          action: LevelTwoPlanterActionType.MOVE_LEFT,
        }),
      suffix: "/levels/2/planter",
      options: {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: LevelTwoPlanterActionType.MOVE_LEFT }),
      },
      body: null,
    },
    {
      label: "decorator action",
      action: (controller: ReturnType<typeof useLevelTwoController>) =>
        controller.runDecoratorAction({
          action: LevelTwoDecoratorActionType.DROP,
          kind: LevelTwoOrnamentKind.STANDARD,
        }),
      suffix: "/levels/2/decorator",
      options: {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: LevelTwoDecoratorActionType.DROP,
          kind: LevelTwoOrnamentKind.STANDARD,
        }),
      },
      body: null,
    },
    {
      label: "recap completion",
      action: (controller: ReturnType<typeof useLevelTwoController>) =>
        controller.finishLevelTwo(),
      suffix: "/levels/2/done",
      options: { method: "POST" },
      body: null,
    },
  ])("when $label is performed", ({ action, suffix, options }) => {
    let fetchMock: ReturnType<typeof vi.fn>

    beforeEach(async () => {
      fetchMock = vi.fn().mockImplementation(async (input: string) => {
        if (input.endsWith(suffix)) {
          if (suffix.endsWith("decorator")) {
            return new Response(
              JSON.stringify({
                action: LevelTwoDecoratorActionType.DROP,
                activeDrops: [],
                levelTwoPoints: 0,
                teamScore: 0,
              }),
              { status: 200, headers: { "Content-Type": "application/json" } }
            )
          }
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
      const hook = renderHook(() => useLevelTwoController(TEST_FIXTURES.gameId))
      await act(async () => {
        await action(hook.result.current)
      })
    })

    it("calls the exact Level Two resource and method", () => {
      expect(fetchMock).toHaveBeenCalledWith(
        `/api/v1/games/${TEST_FIXTURES.gameId}${suffix}`,
        options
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
    let state: { current: ReturnType<typeof useLevelTwoController> }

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
      const hook = renderHook(() => useLevelTwoController(TEST_FIXTURES.gameId))
      await act(async () => {
        await hook.result.current.setReadyForRound()
      })
      state = hook.result
    })

    it("sets the terminal state", () => {
      expect(state.current.terminalError).toBe(terminalError)
    })
  })

  describe("when a mutation fails with a validation message", () => {
    let state: { current: ReturnType<typeof useLevelTwoController> }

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
      const hook = renderHook(() => useLevelTwoController(TEST_FIXTURES.gameId))
      await act(async () => {
        await hook.result.current.setReadyForRound()
      })
      state = hook.result
    })

    it("presents the server mutation message", () => {
      expect(state.current.mutationError).toBe("Both roles are required")
    })
  })

  describe.each<{
    label: string
    body: LevelTwoDecoratorActionRequest
    response: {
      action: LevelTwoDecoratorActionType
      activeDrops: []
      landed?: boolean
      award?: number
      levelTwoPoints: number
      teamScore: number
    }
    soundMethod:
      | "levelTwoOrnamentDropped"
      | "levelTwoOrnamentLanded"
      | "levelTwoOrnamentMissed"
  }>([
    {
      label: "drop",
      body: {
        action: LevelTwoDecoratorActionType.DROP,
        kind: LevelTwoOrnamentKind.STANDARD,
      },
      response: {
        action: LevelTwoDecoratorActionType.DROP,
        activeDrops: [],
        levelTwoPoints: 0,
        teamScore: 0,
      },
      soundMethod: "levelTwoOrnamentDropped",
    },
    {
      label: "successful land",
      body: {
        action: LevelTwoDecoratorActionType.LAND,
        dropId: "drop-1",
        landedAtX: 20,
      },
      response: {
        action: LevelTwoDecoratorActionType.LAND,
        activeDrops: [],
        landed: true,
        award: 10,
        levelTwoPoints: 10,
        teamScore: 10,
      },
      soundMethod: "levelTwoOrnamentLanded",
    },
    {
      label: "missed land",
      body: {
        action: LevelTwoDecoratorActionType.LAND,
        dropId: "drop-1",
        landedAtX: 20,
      },
      response: {
        action: LevelTwoDecoratorActionType.LAND,
        activeDrops: [],
        landed: false,
        levelTwoPoints: 0,
        teamScore: 0,
      },
      soundMethod: "levelTwoOrnamentMissed",
    },
  ])(
    "when the decorator performs a $label",
    ({ body, response, soundMethod }) => {
      beforeEach(async () => {
        vi.spyOn(gameSoundEvents, soundMethod)
        vi.stubGlobal(
          "fetch",
          vi.fn().mockImplementation(async (input: string) => {
            if (input.includes("/levels/2/decorator")) {
              return new Response(JSON.stringify(response), {
                status: 200,
                headers: { "Content-Type": "application/json" },
              })
            }
            return new Response(JSON.stringify(snapshot()), {
              status: 200,
              headers: { "Content-Type": "application/json" },
            })
          })
        )
        const hook = renderHook(() =>
          useLevelTwoController(TEST_FIXTURES.gameId)
        )
        await act(async () => {
          await hook.result.current.runDecoratorAction(body)
        })
      })

      it("publishes the matching ornament sound", () => {
        expect(gameSoundEvents[soundMethod]).toHaveBeenCalledWith(
          TEST_FIXTURES.gameId
        )
      })
    }
  )

  describe.each([
    {
      status: 401,
      terminalError: "unauthorized" as const,
      label: "unauthorized",
    },
    { status: 404, terminalError: "not-found" as const, label: "not found" },
  ])("when snapshot fetch is $label", ({ status, terminalError }) => {
    let state: { current: ReturnType<typeof useLevelTwoController> }

    beforeEach(async () => {
      vi.useFakeTimers()
      vi.stubGlobal(
        "fetch",
        vi
          .fn()
          .mockResolvedValue(
            new Response(JSON.stringify({ message: "Terminal" }), { status })
          )
      )
      const hook = renderHook(() => useLevelTwoController(TEST_FIXTURES.gameId))
      await act(async () => {
        vi.runOnlyPendingTimers()
        await Promise.resolve()
      })
      state = hook.result
    })
    it("sets the terminal state", () => {
      expect(state.current.terminalError).toBe(terminalError)
    })
  })
})
