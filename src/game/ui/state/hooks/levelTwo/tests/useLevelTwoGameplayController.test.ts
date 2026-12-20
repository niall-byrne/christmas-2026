import { act, cleanup, renderHook, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { GameReadResponse } from "@/contracts/game/api/data/game"
import type { LobbyIdentity } from "@/game/ui/state/hooks/lobby/useLobbyController"
import {
  LevelTwoDecoratorActionType,
  LevelTwoDogStatus,
  LevelTwoOrnamentKind,
  LevelTwoPlanterActionType,
  LevelTwoTreeMode,
  type LevelTwoDecoratorActionRequest,
  type LevelTwoPlanterActionRequest,
  type LevelTwoSnapshot,
} from "@/contracts/game/api/data/levelTwo"
import {
  getVisualDogChasePosition,
  isLevelTwoDropHit,
  useLevelTwoGameplayController,
} from "@/game/ui/state/hooks/levelTwo/useLevelTwoGameplayController"

describe("isLevelTwoDropHit", () => {
  it("requires the tree to be planted", () => {
    expect(isLevelTwoDropHit(LevelTwoTreeMode.IDLE, 50, 50)).toBe(false)
  })

  it("accepts the inclusive hit boundary", () => {
    expect(isLevelTwoDropHit(LevelTwoTreeMode.PLANTED, 62, 50)).toBe(true)
  })

  it("rejects a drop outside the hit boundary", () => {
    expect(isLevelTwoDropHit(LevelTwoTreeMode.PLANTED, 63, 50)).toBe(false)
  })
})

describe("useLevelTwoGameplayController", () => {
  const TEST_FIXTURES = {
    identity: {
      playerId: "alice",
      name: "Alice",
      teamId: "team-a",
    } as LobbyIdentity,
  } as const

  function fixtures() {
    const snapshot: GameReadResponse = {
      game: {
        gameId: "game-1",
        name: "Game",
        revision: 2,
        createdAt: "2026-01-01T00:00:00.000Z",
        currentLevel: 2,
        recipients: [],
      },
      teams: [{ teamId: "team-a", name: "Team A", color: "red", score: 10 }],
      players: [{ playerId: "alice", name: "Alice", teamId: "team-a" }],
      lobby: { readinessByPlayerId: { alice: false } },
      levels: {},
    }
    const levelTwo: LevelTwoSnapshot = {
      roundStatus: "level_in_progress",
      roundStartedAt: "2026-01-01T00:00:00.000Z",
      roundEndsAt: "2026-01-01T00:02:00.000Z",
      completedAt: null,
      readinessByPlayerId: { alice: false },
      teamsById: {
        "team-a": {
          planterPlayerId: "alice",
          decoratorPlayerId: null,
          levelTwoPoints: 20,
          remainingExpensiveOrnaments: 4,
          lastDropAt: null,
          tree: {
            positionX: 5,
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
    }
    return { snapshot, levelTwo }
  }

  it("does not predict or expose landing outcomes for visual fall class", () => {
    const { snapshot, levelTwo } = fixtures()
    levelTwo.teamsById["team-a"].decoratorPlayerId = "alice"
    const hook = renderHook(() =>
      useLevelTwoGameplayController({
        snapshot,
        identity: TEST_FIXTURES.identity,
        levelTwo,
        serverOffsetMs: 0,
        onPlanterAction: vi.fn(),
        onDecoratorAction: vi.fn(),
      })
    )
    expect("landingOutcomes" in hook.result.current).toBe(false)
    expect(hook.result.current.teamState?.levelTwoPoints).toBe(20)
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    window.sessionStorage.clear()
  })

  describe("when the player is the Planter", () => {
    let onPlanterAction: ReturnType<
      typeof vi.fn<(body: LevelTwoPlanterActionRequest) => void>
    >

    beforeEach(() => {
      vi.useFakeTimers()
      vi.stubGlobal(
        "requestAnimationFrame",
        (callback: FrameRequestCallback) => {
          callback(0)
          return 1
        }
      )
      vi.stubGlobal("cancelAnimationFrame", vi.fn())
      onPlanterAction = vi.fn<(body: LevelTwoPlanterActionRequest) => void>()
      const { snapshot, levelTwo } = fixtures()
      renderHook(() =>
        useLevelTwoGameplayController({
          snapshot,
          identity: TEST_FIXTURES.identity,
          levelTwo,
          serverOffsetMs: 0,
          onPlanterAction,
          onDecoratorAction:
            vi.fn<(body: LevelTwoDecoratorActionRequest) => void>(),
        })
      )
    })

    it("does not synchronously poll while the tree is idle", () => {
      act(() => {
        vi.advanceTimersByTime(1000)
      })

      expect(onPlanterAction).not.toHaveBeenCalled()
    })

    it.each([
      {
        label: "planted",
        mode: LevelTwoTreeMode.PLANTED,
        positionX: 5,
      },
      {
        label: "moving",
        mode: LevelTwoTreeMode.MOVING_RIGHT,
        positionX: 20,
      },
    ])(
      "does not synchronously poll while the tree is $label",
      ({ mode, positionX }) => {
        const { snapshot, levelTwo } = fixtures()
        levelTwo.teamsById["team-a"].tree.mode = mode
        levelTwo.teamsById["team-a"].tree.positionX = positionX
        const noSync = vi.fn<(body: LevelTwoPlanterActionRequest) => void>()
        renderHook(() =>
          useLevelTwoGameplayController({
            snapshot,
            identity: TEST_FIXTURES.identity,
            levelTwo,
            serverOffsetMs: 0,
            onPlanterAction: noSync,
            onDecoratorAction:
              vi.fn<(body: LevelTwoDecoratorActionRequest) => void>(),
          })
        )

        act(() => {
          vi.advanceTimersByTime(1000)
        })

        expect(noSync).not.toHaveBeenCalled()
      }
    )

    it("derives the Planter role and start-line plant restriction", () => {
      const { snapshot, levelTwo } = fixtures()
      const hook = renderHook(() =>
        useLevelTwoGameplayController({
          snapshot,
          identity: TEST_FIXTURES.identity,
          levelTwo,
          serverOffsetMs: 0,
          onPlanterAction,
          onDecoratorAction:
            vi.fn<(body: LevelTwoDecoratorActionRequest) => void>(),
        })
      )

      expect(hook.result.current.roleLabel).toBe("Planter")
      expect(hook.result.current.plantDisabled).toBe(true)
      expect(hook.result.current.plantHint).toBe(
        "Move the tree away from the left edge, then press Plant."
      )
    })
  })

  describe.each([
    {
      label: "planting",
      mode: LevelTwoTreeMode.PLANTING,
    },
    {
      label: "tackled",
      mode: LevelTwoTreeMode.TACKLED,
    },
  ])("when the Planter tree is $label", ({ mode }) => {
    let onPlanterAction: ReturnType<
      typeof vi.fn<(body: LevelTwoPlanterActionRequest) => void>
    >

    beforeEach(() => {
      vi.useFakeTimers()
      vi.stubGlobal(
        "requestAnimationFrame",
        (callback: FrameRequestCallback) => {
          callback(0)
          return 1
        }
      )
      vi.stubGlobal("cancelAnimationFrame", vi.fn())
      onPlanterAction = vi.fn<(body: LevelTwoPlanterActionRequest) => void>()
      const { snapshot, levelTwo } = fixtures()
      levelTwo.teamsById["team-a"].tree.mode = mode
      renderHook(() =>
        useLevelTwoGameplayController({
          snapshot,
          identity: TEST_FIXTURES.identity,
          levelTwo,
          serverOffsetMs: 0,
          onPlanterAction,
          onDecoratorAction:
            vi.fn<(body: LevelTwoDecoratorActionRequest) => void>(),
        })
      )
      act(() => {
        vi.advanceTimersByTime(1000)
      })
    })

    it("does not send conflict-prone synchronized updates during planting or tackles", () => {
      expect(onPlanterAction).not.toHaveBeenCalled()
    })
  })

  describe("when the dog snapshot is chasing or retreating", () => {
    it("visually stops the chasing dog at the interpolated tree position", () => {
      expect(getVisualDogChasePosition(70, 60, 5)).toBe(65)
      expect(getVisualDogChasePosition(62, 60, 5)).toBe(60)
      expect(getVisualDogChasePosition(58, 60, 5)).toBe(58)
    })

    it("continuously advances chase position toward lane 40", () => {
      vi.useFakeTimers()
      const { snapshot, levelTwo } = fixtures()
      levelTwo.teamsById["team-a"].dog.status = LevelTwoDogStatus.CHASING
      levelTwo.teamsById["team-a"].dog.positionX = 70
      const hook = renderHook(() =>
        useLevelTwoGameplayController({
          snapshot,
          identity: TEST_FIXTURES.identity,
          levelTwo,
          serverOffsetMs: 0,
          onPlanterAction:
            vi.fn<(body: LevelTwoPlanterActionRequest) => void>(),
          onDecoratorAction:
            vi.fn<(body: LevelTwoDecoratorActionRequest) => void>(),
        })
      )

      act(() => {
        vi.advanceTimersByTime(500)
      })

      expect(hook.result.current.displayDogPositionX).toBeLessThan(70)
      expect(hook.result.current.displayDogPositionX).toBeGreaterThanOrEqual(40)
    })

    it("continuously advances retreat position toward lane 100", () => {
      vi.useFakeTimers()
      const { snapshot, levelTwo } = fixtures()
      levelTwo.teamsById["team-a"].dog.status = LevelTwoDogStatus.RETREATING
      levelTwo.teamsById["team-a"].dog.positionX = 40
      const hook = renderHook(() =>
        useLevelTwoGameplayController({
          snapshot,
          identity: TEST_FIXTURES.identity,
          levelTwo,
          serverOffsetMs: 0,
          onPlanterAction:
            vi.fn<(body: LevelTwoPlanterActionRequest) => void>(),
          onDecoratorAction:
            vi.fn<(body: LevelTwoDecoratorActionRequest) => void>(),
        })
      )

      act(() => {
        vi.advanceTimersByTime(500)
      })

      expect(hook.result.current.displayDogPositionX).toBeGreaterThan(40)
      expect(hook.result.current.displayDogPositionX).toBeLessThanOrEqual(100)
    })
  })

  describe("when a tackled snapshot is mounted", () => {
    let getState: () => ReturnType<typeof useLevelTwoGameplayController>

    beforeEach(async () => {
      window.sessionStorage.setItem(
        "levelTwoDecoratedTackle:game-1:team-a",
        "decorated"
      )
      const { snapshot, levelTwo } = fixtures()
      levelTwo.teamsById["team-a"].tree.mode = LevelTwoTreeMode.TACKLED
      levelTwo.teamsById["team-a"].hungOrnaments = []
      const hook = renderHook(() =>
        useLevelTwoGameplayController({
          snapshot,
          identity: TEST_FIXTURES.identity,
          levelTwo,
          serverOffsetMs: 0,
          onPlanterAction:
            vi.fn<(body: LevelTwoPlanterActionRequest) => void>(),
          onDecoratorAction:
            vi.fn<(body: LevelTwoDecoratorActionRequest) => void>(),
        })
      )
      await act(async () => {
        await Promise.resolve()
      })
      getState = () => hook.result.current
    })

    it("renders the tackle state from the snapshot", () => {
      expect(getState().tree?.mode).toBe(LevelTwoTreeMode.TACKLED)
    })
  })

  describe("when the player is the Decorator", () => {
    let onDecoratorAction: ReturnType<
      typeof vi.fn<(body: LevelTwoDecoratorActionRequest) => void>
    >

    beforeEach(() => {
      vi.useFakeTimers()
      vi.stubGlobal(
        "requestAnimationFrame",
        (callback: FrameRequestCallback) => {
          callback(0)
          return 1
        }
      )
      vi.stubGlobal("cancelAnimationFrame", vi.fn())
      onDecoratorAction =
        vi.fn<(body: LevelTwoDecoratorActionRequest) => void>()
      const { snapshot, levelTwo } = fixtures()
      levelTwo.teamsById["team-a"].planterPlayerId = null
      levelTwo.teamsById["team-a"].decoratorPlayerId = "alice"
      levelTwo.teamsById["team-a"].activeDrops = [
        {
          dropId: "drop-1",
          kind: LevelTwoOrnamentKind.STANDARD,
          targetX: 20,
          points: 10,
          startedAt: "2026-01-01T00:00:00.000Z",
          landed: false,
        },
      ]
      renderHook(() =>
        useLevelTwoGameplayController({
          snapshot,
          identity: TEST_FIXTURES.identity,
          levelTwo,
          serverOffsetMs: 0,
          onPlanterAction:
            vi.fn<(body: LevelTwoPlanterActionRequest) => void>(),
          onDecoratorAction,
        })
      )
    })

    it("removes the active ornament after the fall delay without a LAND call", () => {
      act(() => {
        vi.advanceTimersByTime(500)
      })

      expect(onDecoratorAction).not.toHaveBeenCalled()
    })
  })
})
