import { act, cleanup, render, screen, waitFor } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import type { GameReadResponse } from "@/contracts/game/api/data/game"
import type { LobbyIdentity } from "@/game/ui/state/hooks/lobby/useLobbyController"
import {
  LevelTwoDecoratorActionType,
  LevelTwoDogStatus,
  LevelTwoOrnamentKind,
  LevelTwoTreeMode,
  type LevelTwoSnapshot,
} from "@/contracts/game/api/data/levelTwo"
import { LevelTwoGameplayScreen } from "@/game/ui/components/levelTwo/screens/LevelTwoGameplayScreen"

const TEST_FIXTURES = {
  identity: {
    playerId: "alice",
    name: "Alice",
    teamId: "team-a",
  } as LobbyIdentity,
}

function makeSnapshotAndLevelTwo(): {
  snapshot: GameReadResponse
  levelTwo: LevelTwoSnapshot
} {
  const snapshot: GameReadResponse = {
    game: {
      gameId: "game-1",
      name: "Test Game",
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
  const levelTwo = {
    roundStatus: "level_in_progress" as const,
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

describe("LevelTwoGameplayScreen", () => {
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  it("preserves an ornament landing timer across snapshot revisions", () => {
    vi.useFakeTimers()
    const { snapshot, levelTwo } = makeSnapshotAndLevelTwo()
    const drop = {
      dropId: "drop-1",
      kind: LevelTwoOrnamentKind.STANDARD,
      targetX: 20,
      points: 10,
      startedAt: "2026-01-01T00:00:00.000Z",
    }
    levelTwo.teamsById["team-a"].activeDrops = [drop]
    levelTwo.teamsById["team-a"].decoratorPlayerId = "alice"
    const onDecoratorAction = vi.fn()

    const view = render(
      <LevelTwoGameplayScreen
        snapshot={snapshot}
        identity={TEST_FIXTURES.identity}
        levelTwo={levelTwo}
        serverOffsetMs={0}
        inFlight={false}
        mutationError={null}
        onPlanterAction={vi.fn()}
        onDecoratorAction={onDecoratorAction}
      />
    )

    act(() => vi.advanceTimersByTime(500))
    levelTwo.teamsById["team-a"].activeDrops = [{ ...drop }]
    view.rerender(
      <LevelTwoGameplayScreen
        snapshot={snapshot}
        identity={TEST_FIXTURES.identity}
        levelTwo={{ ...levelTwo, teamsById: { ...levelTwo.teamsById } }}
        serverOffsetMs={0}
        inFlight={false}
        mutationError={null}
        onPlanterAction={vi.fn()}
        onDecoratorAction={onDecoratorAction}
      />
    )

    act(() => vi.advanceTimersByTime(1000))

    expect(onDecoratorAction).toHaveBeenCalledWith({
      action: LevelTwoDecoratorActionType.LAND,
      dropId: "drop-1",
      landedAtX: 20,
    })
    vi.useRealTimers()
  })

  it("shows the decorated combined tackled asset after the server clears hung ornaments", async () => {
    const { snapshot, levelTwo } = makeSnapshotAndLevelTwo()
    levelTwo.teamsById["team-a"].hungOrnaments = [
      {
        id: "hung-1",
        kind: LevelTwoOrnamentKind.STANDARD,
        offsetX: 20,
        offsetY: 0,
        points: 10,
        hungAt: "2026-01-01T00:00:30.000Z",
      },
    ]

    const view = render(
      <LevelTwoGameplayScreen
        snapshot={snapshot}
        identity={TEST_FIXTURES.identity}
        levelTwo={levelTwo}
        serverOffsetMs={0}
        inFlight={false}
        mutationError={null}
        onPlanterAction={vi.fn()}
        onDecoratorAction={vi.fn()}
      />
    )

    await act(async () => {
      await new Promise((resolve) => window.setTimeout(resolve, 10))
    })

    levelTwo.teamsById["team-a"].tree.mode = LevelTwoTreeMode.TACKLED
    levelTwo.teamsById["team-a"].hungOrnaments = []
    levelTwo.teamsById["team-a"].dog.status = LevelTwoDogStatus.CHASING
    view.rerender(
      <LevelTwoGameplayScreen
        snapshot={snapshot}
        identity={TEST_FIXTURES.identity}
        levelTwo={{
          ...levelTwo,
          teamsById: { ...levelTwo.teamsById },
        }}
        serverOffsetMs={0}
        inFlight={false}
        mutationError={null}
        onPlanterAction={vi.fn()}
        onDecoratorAction={vi.fn()}
      />
    )

    await waitFor(() => {
      const tackledImage = screen.getByRole("img", {
        name: "Christmas tree being tackled by the dog",
      })
      expect(tackledImage.getAttribute("src")).toContain(
        "tree-decorated-tackled.gif"
      )
    })
    expect(
      screen.queryByRole("img", { name: "Running dog chasing the tree" })
    ).toBeNull()
  })

  it("disables Plant and explains the start-line restriction", () => {
    const { snapshot, levelTwo } = makeSnapshotAndLevelTwo()

    render(
      <LevelTwoGameplayScreen
        snapshot={snapshot}
        identity={TEST_FIXTURES.identity}
        levelTwo={levelTwo}
        serverOffsetMs={0}
        inFlight={false}
        mutationError={null}
        onPlanterAction={vi.fn()}
        onDecoratorAction={vi.fn()}
      />
    )

    expect(
      screen.getByRole("button", { name: "Plant" }).getAttribute("disabled")
    ).not.toBeNull()
    expect(screen.getByText("Move past the start line to plant")).toBeTruthy()
  })
})
