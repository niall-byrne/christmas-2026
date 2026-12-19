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
import { useLevelTwoGameplayController } from "@/game/ui/state/hooks/levelTwo/useLevelTwoGameplayController"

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

    it("periodically sends synchronized Planter position updates", () => {
      act(() => {
        vi.advanceTimersByTime(250)
      })

      expect(onPlanterAction).toHaveBeenCalledWith({
        action: LevelTwoPlanterActionType.SYNC_POSITION,
      })
    })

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
        "Move past the start line to plant"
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

    it("does not send synchronized position updates", () => {
      expect(onPlanterAction).not.toHaveBeenCalled()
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

    it("restores the pre-tackle decorated asset state", async () => {
      await waitFor(() => {
        expect(getState().tackledUsesDecoratedSprite).toBe(true)
      })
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

    it("sends LAND for the active ornament after the fall delay", () => {
      act(() => {
        vi.advanceTimersByTime(1500)
      })

      expect(onDecoratorAction).toHaveBeenCalledWith({
        action: LevelTwoDecoratorActionType.LAND,
        dropId: "drop-1",
        landedAtX: 20,
      })
    })
  })
})
