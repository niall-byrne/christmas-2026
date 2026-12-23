import { act, cleanup, render, screen, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { GameReadResponse } from "@/contracts/game/api/data/game"
import type { LobbyIdentity } from "@/game/ui/state/hooks/lobby/useLobbyController"
import {
  LevelTwoDecoratorActionType,
  LevelTwoDogStatus,
  LevelTwoOrnamentKind,
  LevelTwoPlanterActionType,
  LevelTwoTreeMode,
  type LevelTwoSnapshot,
} from "@/contracts/game/api/data/levelTwo"
import { LevelTwoGameplayScreen } from "@/game/ui/components/levelTwo/screens/LevelTwoGameplayScreen"
import { levelTwoCopy } from "@/game/ui/strings/levelTwo"
import { gameSoundEvents } from "@/game/ui/sound/gameSoundEventGenerator"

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
    vi.restoreAllMocks()
  })

  it.each([
    { remainingSeconds: 31, urgent: false },
    { remainingSeconds: 30, urgent: true },
  ])(
    "styles the round timer with $remainingSeconds seconds remaining",
    ({ remainingSeconds, urgent }) => {
      vi.useFakeTimers()
      vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"))
      const { snapshot, levelTwo } = makeSnapshotAndLevelTwo()
      levelTwo.roundEndsAt = new Date(
        Date.now() + remainingSeconds * 1000
      ).toISOString()

      render(
        <LevelTwoGameplayScreen
          snapshot={snapshot}
          identity={TEST_FIXTURES.identity}
          levelTwo={levelTwo}
          serverOffsetMs={0}
          mutationError={null}
          onPlanterAction={vi.fn()}
          onDecoratorAction={vi.fn()}
        />
      )

      const timer = screen.getByRole("timer")
      expect(timer.className.includes("bg-red-100")).toBe(urgent)
    }
  )

  it("preserves an ornament landing timer across snapshot revisions", () => {
    vi.useFakeTimers()
    const { snapshot, levelTwo } = makeSnapshotAndLevelTwo()
    const drop = {
      dropId: "drop-1",
      kind: LevelTwoOrnamentKind.STANDARD,
      targetX: 20,
      points: 10,
      startedAt: "2026-01-01T00:00:00.000Z",
      landed: false,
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
        mutationError={null}
        onPlanterAction={vi.fn()}
        onDecoratorAction={onDecoratorAction}
      />
    )

    act(() => vi.advanceTimersByTime(1000))

    expect(onDecoratorAction).not.toHaveBeenCalled()
    vi.useRealTimers()
  })

  it("releases movement after the tackled snapshot expires", () => {
    const { snapshot, levelTwo } = makeSnapshotAndLevelTwo()
    levelTwo.teamsById["team-a"].planterPlayerId = "alice"
    levelTwo.teamsById["team-a"].tree.mode = LevelTwoTreeMode.TACKLED
    levelTwo.teamsById["team-a"].tree.tackledUntil = "2026-01-01T00:00:15.000Z"

    const view = render(
      <LevelTwoGameplayScreen
        snapshot={snapshot}
        identity={TEST_FIXTURES.identity}
        levelTwo={levelTwo}
        serverOffsetMs={0}
        mutationError={null}
        onPlanterAction={vi.fn()}
        onDecoratorAction={vi.fn()}
      />
    )

    expect(
      (screen.getByRole("button", { name: "Move Left" }) as HTMLButtonElement)
        .disabled
    ).toBe(true)

    levelTwo.teamsById["team-a"].tree.mode = LevelTwoTreeMode.IDLE
    levelTwo.teamsById["team-a"].tree.tackledUntil = null
    view.rerender(
      <LevelTwoGameplayScreen
        snapshot={snapshot}
        identity={TEST_FIXTURES.identity}
        levelTwo={levelTwo}
        serverOffsetMs={0}
        mutationError={null}
        onPlanterAction={vi.fn()}
        onDecoratorAction={vi.fn()}
      />
    )

    expect(
      (screen.getByRole("button", { name: "Move Left" }) as HTMLButtonElement)
        .disabled
    ).toBe(false)
  })

  it("shows the bare combined tackled asset after the server clears hung ornaments", async () => {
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
        "tree-bare-tackled.gif"
      )
    })
    expect(
      screen.queryByRole("img", { name: "Running dog chasing the tree" })
    ).toBeNull()
  })

  it("shows the decorated combined tackled asset while decorated ornaments remain hung", () => {
    const { snapshot, levelTwo } = makeSnapshotAndLevelTwo()
    levelTwo.teamsById["team-a"].tree.mode = LevelTwoTreeMode.TACKLED
    levelTwo.teamsById["team-a"].hungOrnaments = [
      {
        id: "hung-1",
        kind: LevelTwoOrnamentKind.STANDARD,
        offsetX: 50,
        offsetY: 0,
        points: 10,
        hungAt: "2026-01-01T00:00:30.000Z",
      },
    ]

    render(
      <LevelTwoGameplayScreen
        snapshot={snapshot}
        identity={TEST_FIXTURES.identity}
        levelTwo={levelTwo}
        serverOffsetMs={0}
        mutationError={null}
        onPlanterAction={vi.fn()}
        onDecoratorAction={vi.fn()}
      />
    )

    expect(
      screen
        .getByRole("img", { name: "Christmas tree being tackled by the dog" })
        .getAttribute("src")
    ).toContain("tree-decorated-tackled.gif")
  })

  it("releases planting controls and enables movement after the planted snapshot arrives", () => {
    const { snapshot, levelTwo } = makeSnapshotAndLevelTwo()
    levelTwo.teamsById["team-a"].planterPlayerId = "alice"
    levelTwo.teamsById["team-a"].tree.mode = LevelTwoTreeMode.PLANTING
    levelTwo.teamsById["team-a"].tree.plantReadyAt = "2026-01-01T00:00:02.000Z"

    const view = render(
      <LevelTwoGameplayScreen
        snapshot={snapshot}
        identity={TEST_FIXTURES.identity}
        levelTwo={levelTwo}
        serverOffsetMs={0}
        mutationError={null}
        onPlanterAction={vi.fn()}
        onDecoratorAction={vi.fn()}
      />
    )

    expect(
      (screen.getByRole("button", { name: "Move Left" }) as HTMLButtonElement)
        .disabled
    ).toBe(true)

    levelTwo.teamsById["team-a"].tree.mode = LevelTwoTreeMode.PLANTED
    levelTwo.teamsById["team-a"].tree.plantReadyAt = null
    view.rerender(
      <LevelTwoGameplayScreen
        snapshot={snapshot}
        identity={TEST_FIXTURES.identity}
        levelTwo={levelTwo}
        serverOffsetMs={0}
        mutationError={null}
        onPlanterAction={vi.fn()}
        onDecoratorAction={vi.fn()}
      />
    )

    expect(
      (screen.getByRole("button", { name: "Move Left" }) as HTMLButtonElement)
        .disabled
    ).toBe(false)
    expect(
      (screen.getByRole("button", { name: "Move Right" }) as HTMLButtonElement)
        .disabled
    ).toBe(false)
  })

  it("keeps the normal wheel tree while planting and swaps only after planted", () => {
    const { snapshot, levelTwo } = makeSnapshotAndLevelTwo()
    levelTwo.teamsById["team-a"].tree.mode = LevelTwoTreeMode.PLANTING

    const view = render(
      <LevelTwoGameplayScreen
        snapshot={snapshot}
        identity={TEST_FIXTURES.identity}
        levelTwo={levelTwo}
        serverOffsetMs={0}
        mutationError={null}
        onPlanterAction={vi.fn()}
        onDecoratorAction={vi.fn()}
      />
    )

    expect(
      screen.getByAltText("Bare Christmas tree").getAttribute("src")
    ).toContain("tree-bare.png")

    levelTwo.teamsById["team-a"].tree.mode = LevelTwoTreeMode.PLANTED
    view.rerender(
      <LevelTwoGameplayScreen
        snapshot={snapshot}
        identity={TEST_FIXTURES.identity}
        levelTwo={levelTwo}
        serverOffsetMs={0}
        mutationError={null}
        onPlanterAction={vi.fn()}
        onDecoratorAction={vi.fn()}
      />
    )

    expect(
      screen.getByAltText("Bare Christmas tree").getAttribute("src")
    ).toContain("tree-bare-planted.png")
  })

  it("renders the centered decoration crane", () => {
    const { snapshot, levelTwo } = makeSnapshotAndLevelTwo()
    render(
      <LevelTwoGameplayScreen
        snapshot={snapshot}
        identity={TEST_FIXTURES.identity}
        levelTwo={levelTwo}
        serverOffsetMs={0}
        mutationError={null}
        onPlanterAction={vi.fn().mockResolvedValue(null)}
        onDecoratorAction={vi.fn().mockResolvedValue(null)}
      />
    )

    expect(screen.getByLabelText("Decoration crane and grabber")).toBeTruthy()
  })

  it("allows the planted tree to be moved with a discrete server action", () => {
    const { snapshot, levelTwo } = makeSnapshotAndLevelTwo()
    levelTwo.teamsById["team-a"].planterPlayerId = "alice"
    levelTwo.teamsById["team-a"].tree.mode = LevelTwoTreeMode.PLANTED
    levelTwo.teamsById["team-a"].tree.positionX = 0
    const onPlanterAction = vi.fn().mockResolvedValue(null)

    render(
      <LevelTwoGameplayScreen
        snapshot={snapshot}
        identity={TEST_FIXTURES.identity}
        levelTwo={levelTwo}
        serverOffsetMs={0}
        mutationError={null}
        onPlanterAction={onPlanterAction}
        onDecoratorAction={vi.fn().mockResolvedValue(null)}
      />
    )

    const movementSound = vi.spyOn(gameSoundEvents, "levelTwoTreeMoved")
    screen.getByRole("button", { name: "Move Right" }).click()
    expect(movementSound).toHaveBeenCalledWith("game-1")
    expect(onPlanterAction).toHaveBeenCalledWith({
      action: LevelTwoPlanterActionType.MOVE_RIGHT,
    })
  })

  it("supports ArrowLeft and ArrowRight for the Planter", () => {
    const { snapshot, levelTwo } = makeSnapshotAndLevelTwo()
    levelTwo.teamsById["team-a"].planterPlayerId = "alice"
    levelTwo.teamsById["team-a"].tree.mode = LevelTwoTreeMode.PLANTED
    levelTwo.teamsById["team-a"].tree.positionX = 0
    const onPlanterAction = vi.fn().mockResolvedValue(null)

    render(
      <LevelTwoGameplayScreen
        snapshot={snapshot}
        identity={TEST_FIXTURES.identity}
        levelTwo={levelTwo}
        serverOffsetMs={0}
        mutationError={null}
        onPlanterAction={onPlanterAction}
        onDecoratorAction={vi.fn().mockResolvedValue(null)}
      />
    )

    window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft" }))
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight" }))

    expect(onPlanterAction).toHaveBeenNthCalledWith(1, {
      action: LevelTwoPlanterActionType.MOVE_LEFT,
    })
    expect(onPlanterAction).toHaveBeenNthCalledWith(2, {
      action: LevelTwoPlanterActionType.MOVE_RIGHT,
    })
  })

  it("disables movement controls while the tree is interpolating", () => {
    const { snapshot, levelTwo } = makeSnapshotAndLevelTwo()
    levelTwo.teamsById["team-a"].planterPlayerId = "alice"
    levelTwo.teamsById["team-a"].tree.mode = LevelTwoTreeMode.IDLE
    levelTwo.teamsById["team-a"].tree.positionX = 50

    const view = render(
      <LevelTwoGameplayScreen
        snapshot={snapshot}
        identity={TEST_FIXTURES.identity}
        levelTwo={levelTwo}
        serverOffsetMs={0}
        mutationError={null}
        onPlanterAction={vi.fn().mockResolvedValue(null)}
        onDecoratorAction={vi.fn().mockResolvedValue(null)}
      />
    )

    levelTwo.teamsById["team-a"].tree.positionX = 60
    view.rerender(
      <LevelTwoGameplayScreen
        snapshot={snapshot}
        identity={TEST_FIXTURES.identity}
        levelTwo={levelTwo}
        serverOffsetMs={0}
        mutationError={null}
        onPlanterAction={vi.fn().mockResolvedValue(null)}
        onDecoratorAction={vi.fn().mockResolvedValue(null)}
      />
    )

    expect(
      (screen.getByRole("button", { name: "Move Left" }) as HTMLButtonElement)
        .disabled
    ).toBe(true)
    expect(
      (screen.getByRole("button", { name: "Move Right" }) as HTMLButtonElement)
        .disabled
    ).toBe(true)
    expect(
      (screen.getByRole("button", { name: "Plant" }) as HTMLButtonElement)
        .disabled
    ).toBe(true)
  })

  it("closes the grabber after a server-returned ornament finishes falling", async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"))
    const { snapshot, levelTwo } = makeSnapshotAndLevelTwo()
    levelTwo.teamsById["team-a"].decoratorPlayerId = "alice"
    levelTwo.teamsById["team-a"].activeDrops = [
      {
        dropId: "drop-close-grabber",
        kind: LevelTwoOrnamentKind.STANDARD,
        targetX: 50,
        points: 10,
        startedAt: "2026-01-01T00:00:00.000Z",
        landed: false,
      },
    ]

    render(
      <LevelTwoGameplayScreen
        snapshot={snapshot}
        identity={TEST_FIXTURES.identity}
        levelTwo={levelTwo}
        serverOffsetMs={0}
        mutationError={null}
        onPlanterAction={vi.fn()}
        onDecoratorAction={vi.fn()}
      />
    )

    const grabber = screen
      .getByLabelText("Decoration crane and grabber")
      .querySelector("img")
    expect(grabber?.getAttribute("src")).toContain("grabber-open.png")

    await act(async () => {
      await vi.advanceTimersByTimeAsync(500)
    })

    expect(grabber?.getAttribute("src")).toContain("grabber-closed.png")
  })

  it("renders the running dog at a smaller ground-aligned size with chase transition timing", () => {
    const { snapshot, levelTwo } = makeSnapshotAndLevelTwo()
    levelTwo.teamsById["team-a"].dog.status = LevelTwoDogStatus.CHASING
    levelTwo.teamsById["team-a"].dog.positionX = 70

    render(
      <LevelTwoGameplayScreen
        snapshot={snapshot}
        identity={TEST_FIXTURES.identity}
        levelTwo={levelTwo}
        serverOffsetMs={0}
        mutationError={null}
        onPlanterAction={vi.fn().mockResolvedValue(null)}
        onDecoratorAction={vi.fn().mockResolvedValue(null)}
      />
    )

    const dog = screen.getByAltText("Running dog chasing the tree")
    expect(dog.className).toContain("w-[11%]")
    expect(dog.className).toContain("bottom-[72px]")
    expect(dog.className).toContain("scale-x-[-1]")
  })

  it("keeps the same dog sprite element when chase changes to retreat", () => {
    const { snapshot, levelTwo } = makeSnapshotAndLevelTwo()
    levelTwo.teamsById["team-a"].dog.status = LevelTwoDogStatus.CHASING
    levelTwo.teamsById["team-a"].dog.positionX = 70

    const view = render(
      <LevelTwoGameplayScreen
        snapshot={snapshot}
        identity={TEST_FIXTURES.identity}
        levelTwo={levelTwo}
        serverOffsetMs={0}
        mutationError={null}
        onPlanterAction={vi.fn()}
        onDecoratorAction={vi.fn()}
      />
    )

    const chasingDog = screen.getByAltText("Running dog chasing the tree")

    levelTwo.teamsById["team-a"].dog.status = LevelTwoDogStatus.RETREATING
    levelTwo.teamsById["team-a"].dog.positionX = 40
    view.rerender(
      <LevelTwoGameplayScreen
        snapshot={snapshot}
        identity={TEST_FIXTURES.identity}
        levelTwo={levelTwo}
        serverOffsetMs={0}
        mutationError={null}
        onPlanterAction={vi.fn()}
        onDecoratorAction={vi.fn()}
      />
    )

    const retreatingDog = screen.getByAltText("Dog retreating")
    expect(retreatingDog).toBe(chasingDog)
  })

  it("shows planted guidance instead of a generic miss when the tree is not planted", async () => {
    const { snapshot, levelTwo } = makeSnapshotAndLevelTwo()
    levelTwo.teamsById["team-a"].decoratorPlayerId = "alice"
    levelTwo.teamsById["team-a"].tree.mode = LevelTwoTreeMode.IDLE
    const onDecoratorAction = vi.fn().mockResolvedValue({
      landed: false,
      award: 0,
    })

    render(
      <LevelTwoGameplayScreen
        snapshot={snapshot}
        identity={TEST_FIXTURES.identity}
        levelTwo={levelTwo}
        serverOffsetMs={0}
        mutationError={null}
        onPlanterAction={vi.fn()}
        onDecoratorAction={onDecoratorAction}
      />
    )

    screen.getByRole("button", { name: "Drop Standard" }).click()

    await waitFor(() => {
      expect(screen.getByText(/Plant the tree first/)).toBeTruthy()
    })
  })

  it("describes a successful landing as an ornament hung", async () => {
    const { snapshot, levelTwo } = makeSnapshotAndLevelTwo()
    levelTwo.teamsById["team-a"].decoratorPlayerId = "alice"
    levelTwo.teamsById["team-a"].tree.mode = LevelTwoTreeMode.PLANTED
    const onDecoratorAction = vi.fn().mockResolvedValue({
      landed: true,
      award: 10,
    })

    render(
      <LevelTwoGameplayScreen
        snapshot={snapshot}
        identity={TEST_FIXTURES.identity}
        levelTwo={levelTwo}
        serverOffsetMs={0}
        mutationError={null}
        onPlanterAction={vi.fn()}
        onDecoratorAction={onDecoratorAction}
      />
    )

    screen.getByRole("button", { name: "Drop Standard" }).click()

    expect(await screen.findByText(levelTwoCopy.ornamentHung(10))).toBeTruthy()
  })

  it("remounts repeated identical feedback so subsequent drops remain visible", async () => {
    const { snapshot, levelTwo } = makeSnapshotAndLevelTwo()
    levelTwo.teamsById["team-a"].decoratorPlayerId = "alice"
    levelTwo.teamsById["team-a"].tree.mode = LevelTwoTreeMode.IDLE
    const onDecoratorAction = vi
      .fn()
      .mockResolvedValue({ landed: false, award: 0 })

    render(
      <LevelTwoGameplayScreen
        snapshot={snapshot}
        identity={TEST_FIXTURES.identity}
        levelTwo={levelTwo}
        serverOffsetMs={0}
        mutationError={null}
        onPlanterAction={vi.fn()}
        onDecoratorAction={onDecoratorAction}
      />
    )

    const button = screen.getByRole("button", { name: "Drop Standard" })
    button.click()

    await waitFor(() => {
      expect(screen.getByText(/Plant the tree first/)).toBeTruthy()
    })
    const firstOverlay = screen.getByText(/Plant the tree first/)

    button.click()

    await waitFor(() => {
      expect(screen.getByText(/Plant the tree first/)).toBeTruthy()
    })
    const secondOverlay = screen.getByText(/Plant the tree first/)
    expect(secondOverlay).not.toBe(firstOverlay)
  })

  it("uses white decorator drop button styling", () => {
    const { snapshot, levelTwo } = makeSnapshotAndLevelTwo()
    levelTwo.teamsById["team-a"].decoratorPlayerId = "alice"

    render(
      <LevelTwoGameplayScreen
        snapshot={snapshot}
        identity={TEST_FIXTURES.identity}
        levelTwo={levelTwo}
        serverOffsetMs={0}
        mutationError={null}
        onPlanterAction={vi.fn()}
        onDecoratorAction={vi.fn()}
      />
    )

    expect(
      screen.getByRole("button", { name: "Drop Standard" }).className
    ).toContain("bg-primary")
    expect(
      screen.getByRole("button", { name: "Drop Expensive" }).className
    ).toContain("bg-primary")
  })

  it("renders immediately from the DROP response before a snapshot reconnect", async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"))
    const { snapshot, levelTwo } = makeSnapshotAndLevelTwo()
    levelTwo.teamsById["team-a"].decoratorPlayerId = "alice"
    levelTwo.teamsById["team-a"].tree.mode = LevelTwoTreeMode.PLANTED
    const onDecoratorAction = vi.fn().mockResolvedValue({
      landed: false,
      award: 0,
      activeDrops: [
        {
          dropId: "drop-response-immediate",
          kind: LevelTwoOrnamentKind.STANDARD,
          targetX: 50,
          points: 10,
          startedAt: "2026-01-01T00:00:00.000Z",
          landed: false,
        },
      ],
    })

    const view = render(
      <LevelTwoGameplayScreen
        snapshot={snapshot}
        identity={TEST_FIXTURES.identity}
        levelTwo={levelTwo}
        serverOffsetMs={0}
        mutationError={null}
        onPlanterAction={vi.fn()}
        onDecoratorAction={onDecoratorAction}
      />
    )

    screen.getByRole("button", { name: "Drop Standard" }).click()

    await act(async () => {
      await Promise.resolve()
    })
    expect(
      view.container.querySelectorAll(".level-two-falling-ornament")
    ).toHaveLength(1)
  })

  it("drops exactly one ornament for one standard Drop click", async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"))
    const { snapshot, levelTwo } = makeSnapshotAndLevelTwo()
    levelTwo.teamsById["team-a"].decoratorPlayerId = "alice"
    levelTwo.teamsById["team-a"].tree.positionX = 50
    levelTwo.teamsById["team-a"].tree.mode = LevelTwoTreeMode.PLANTED
    const onDecoratorAction = vi.fn().mockResolvedValue({
      action: LevelTwoDecoratorActionType.DROP,
      activeDrops: [
        {
          dropId: "drop-single",
          kind: LevelTwoOrnamentKind.STANDARD,
          targetX: 50,
          points: 10,
          startedAt: "2026-01-01T00:00:00.000Z",
          landed: false,
        },
      ],
      landed: false,
      award: 0,
      levelTwoPoints: 0,
      teamScore: 0,
    })

    const view = render(
      <LevelTwoGameplayScreen
        snapshot={snapshot}
        identity={TEST_FIXTURES.identity}
        levelTwo={levelTwo}
        serverOffsetMs={0}
        mutationError={null}
        onPlanterAction={vi.fn().mockResolvedValue(null)}
        onDecoratorAction={onDecoratorAction}
      />
    )

    screen.getByRole("button", { name: "Drop Standard" }).click()

    levelTwo.teamsById["team-a"].activeDrops = [
      {
        dropId: "drop-single",
        kind: LevelTwoOrnamentKind.STANDARD,
        targetX: 50,
        points: 10,
        startedAt: "2026-01-01T00:00:00.000Z",
        landed: false,
      },
    ]
    view.rerender(
      <LevelTwoGameplayScreen
        snapshot={snapshot}
        identity={TEST_FIXTURES.identity}
        levelTwo={levelTwo}
        serverOffsetMs={0}
        mutationError={null}
        onPlanterAction={vi.fn().mockResolvedValue(null)}
        onDecoratorAction={onDecoratorAction}
      />
    )

    expect(onDecoratorAction).toHaveBeenCalledTimes(1)
    expect(
      view.container.querySelectorAll(".level-two-falling-ornament")
    ).toHaveLength(1)

    await act(async () => {
      await vi.advanceTimersByTimeAsync(600)
    })

    expect(
      view.container.querySelectorAll(".level-two-falling-ornament")
    ).toHaveLength(0)
  })

  it("allows repeated server-predicted Drop requests for the server cooldown to enforce", () => {
    vi.useFakeTimers()
    let resolveDrop: ((value: unknown) => void) | undefined
    const onDecoratorAction = vi.fn().mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveDrop = resolve
        })
    )
    const { snapshot, levelTwo } = makeSnapshotAndLevelTwo()
    levelTwo.teamsById["team-a"].decoratorPlayerId = "alice"

    render(
      <LevelTwoGameplayScreen
        snapshot={snapshot}
        identity={TEST_FIXTURES.identity}
        levelTwo={levelTwo}
        serverOffsetMs={0}
        mutationError={null}
        onPlanterAction={vi.fn().mockResolvedValue(null)}
        onDecoratorAction={onDecoratorAction}
      />
    )

    const button = screen.getByRole("button", { name: "Drop Standard" })
    button.click()
    button.click()

    expect(onDecoratorAction).toHaveBeenCalledTimes(2)
    resolveDrop?.({
      action: LevelTwoDecoratorActionType.DROP,
      activeDrops: [],
      landed: false,
      award: 0,
      levelTwoPoints: 0,
      teamScore: 0,
    })
  })

  it("continues rendering new ornaments after the dog starts chasing", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"))
    const { snapshot, levelTwo } = makeSnapshotAndLevelTwo()
    levelTwo.teamsById["team-a"].decoratorPlayerId = "alice"
    levelTwo.teamsById["team-a"].tree.mode = LevelTwoTreeMode.PLANTED

    levelTwo.teamsById["team-a"].activeDrops = Array.from(
      { length: 12 },
      (_, index) => ({
        dropId: `rapid-drop-${index}`,
        kind: LevelTwoOrnamentKind.STANDARD,
        targetX: 50,
        points: 10,
        startedAt: new Date(2026, 0, 1, 0, 0, 0, index * 10).toISOString(),
        landed: false,
      })
    )

    const view = render(
      <LevelTwoGameplayScreen
        snapshot={snapshot}
        identity={TEST_FIXTURES.identity}
        levelTwo={levelTwo}
        serverOffsetMs={0}
        mutationError={null}
        onPlanterAction={vi.fn()}
        onDecoratorAction={vi
          .fn()
          .mockResolvedValue({ landed: false, award: 0 })}
      />
    )

    levelTwo.teamsById["team-a"].dog.status = LevelTwoDogStatus.CHASING
    levelTwo.teamsById["team-a"].dog.positionX = 70
    levelTwo.teamsById["team-a"].activeDrops = [
      ...levelTwo.teamsById["team-a"].activeDrops,
      {
        dropId: "rapid-drop-after-dog",
        kind: LevelTwoOrnamentKind.STANDARD,
        targetX: 50,
        points: 10,
        startedAt: "2026-01-01T00:00:00.500Z",
        landed: false,
      },
    ]

    view.rerender(
      <LevelTwoGameplayScreen
        snapshot={snapshot}
        identity={TEST_FIXTURES.identity}
        levelTwo={levelTwo}
        serverOffsetMs={0}
        mutationError={null}
        onPlanterAction={vi.fn()}
        onDecoratorAction={vi
          .fn()
          .mockResolvedValue({ landed: false, award: 0 })}
      />
    )

    expect(
      view.container.querySelectorAll(".level-two-falling-ornament")
    ).toHaveLength(13)
  })

  it("always drops ornaments through the fixed center lane", () => {
    const { snapshot, levelTwo } = makeSnapshotAndLevelTwo()
    levelTwo.teamsById["team-a"].decoratorPlayerId = "alice"
    levelTwo.teamsById["team-a"].tree.positionX = 42
    levelTwo.teamsById["team-a"].tree.mode = LevelTwoTreeMode.PLANTED
    const onDecoratorAction = vi.fn().mockResolvedValue(null)

    render(
      <LevelTwoGameplayScreen
        snapshot={snapshot}
        identity={TEST_FIXTURES.identity}
        levelTwo={levelTwo}
        serverOffsetMs={0}
        mutationError={null}
        onPlanterAction={vi.fn().mockResolvedValue(null)}
        onDecoratorAction={onDecoratorAction}
      />
    )

    screen.getByRole("button", { name: "Drop Standard" }).click()
    expect(onDecoratorAction).toHaveBeenCalledWith({
      action: LevelTwoDecoratorActionType.DROP,
      kind: LevelTwoOrnamentKind.STANDARD,
      targetX: 50,
    })
  })

  it("renders active ornaments in the fixed center lane even if stale snapshot target differs", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"))
    const { snapshot, levelTwo } = makeSnapshotAndLevelTwo()
    levelTwo.teamsById["team-a"].decoratorPlayerId = "alice"
    levelTwo.teamsById["team-a"].activeDrops = [
      {
        dropId: "drop-stale-target",
        kind: LevelTwoOrnamentKind.STANDARD,
        targetX: 20,
        points: 10,
        startedAt: "2026-01-01T00:00:00.000Z",
        landed: false,
      },
    ]

    const view = render(
      <LevelTwoGameplayScreen
        snapshot={snapshot}
        identity={TEST_FIXTURES.identity}
        levelTwo={levelTwo}
        serverOffsetMs={0}
        mutationError={null}
        onPlanterAction={vi.fn().mockResolvedValue(null)}
        onDecoratorAction={vi.fn().mockResolvedValue(null)}
      />
    )

    const ornament = view.container.querySelector(".level-two-falling-ornament")
    expect(ornament).not.toBeNull()
    expect((ornament as HTMLElement).style.left).toBe("50%")
  })

  it("uses the hit fall animation and removes it when the animation ends", async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"))
    const { snapshot, levelTwo } = makeSnapshotAndLevelTwo()
    levelTwo.teamsById["team-a"].decoratorPlayerId = "alice"
    levelTwo.teamsById["team-a"].tree.positionX = 50
    levelTwo.teamsById["team-a"].tree.mode = LevelTwoTreeMode.PLANTED
    levelTwo.teamsById["team-a"].activeDrops = [
      {
        dropId: "drop-hit",
        kind: LevelTwoOrnamentKind.STANDARD,
        targetX: 50,
        points: 10,
        startedAt: "2026-01-01T00:00:00.000Z",
        landed: true,
      },
    ]
    const onDecoratorAction = vi
      .fn()
      .mockResolvedValue({ landed: true, award: 10 })

    const view = render(
      <LevelTwoGameplayScreen
        snapshot={snapshot}
        identity={TEST_FIXTURES.identity}
        levelTwo={levelTwo}
        serverOffsetMs={0}
        mutationError={null}
        onPlanterAction={vi.fn().mockResolvedValue(null)}
        onDecoratorAction={onDecoratorAction}
      />
    )

    expect(
      view.container.querySelector(".level-two-falling-ornament")
    ).not.toBeNull()

    const hitOrnament = view.container.querySelector(
      ".level-two-ornament-fall-hit"
    ) as HTMLElement | null
    expect(hitOrnament).not.toBeNull()
    expect(hitOrnament?.style.animationDuration).toBe("250ms")

    await act(async () => {
      await vi.advanceTimersByTimeAsync(300)
    })

    expect(
      view.container.querySelector(".level-two-falling-ornament")
    ).toBeNull()
    expect(onDecoratorAction).not.toHaveBeenCalled()
    expect(
      view.container.querySelector(".level-two-falling-ornament-hit")
    ).toBeNull()
  })

  it("uses the full miss fall animation and removes it at animation end", async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"))
    const { snapshot, levelTwo } = makeSnapshotAndLevelTwo()
    levelTwo.teamsById["team-a"].decoratorPlayerId = "alice"
    levelTwo.teamsById["team-a"].tree.positionX = 20
    levelTwo.teamsById["team-a"].tree.mode = LevelTwoTreeMode.PLANTED
    levelTwo.teamsById["team-a"].activeDrops = [
      {
        dropId: "drop-miss",
        kind: LevelTwoOrnamentKind.STANDARD,
        targetX: 50,
        points: 10,
        startedAt: "2026-01-01T00:00:00.000Z",
        landed: false,
      },
    ]

    const view = render(
      <LevelTwoGameplayScreen
        snapshot={snapshot}
        identity={TEST_FIXTURES.identity}
        levelTwo={levelTwo}
        serverOffsetMs={0}
        mutationError={null}
        onPlanterAction={vi.fn().mockResolvedValue(null)}
        onDecoratorAction={vi
          .fn()
          .mockResolvedValue({ landed: false, award: 0 })}
      />
    )

    const missOrnament = view.container.querySelector(
      ".level-two-ornament-fall-miss"
    ) as HTMLElement | null
    expect(missOrnament).not.toBeNull()
    expect(missOrnament?.style.animationDuration).toBe("500ms")

    await act(async () => {
      await vi.advanceTimersByTimeAsync(500)
    })

    expect(
      view.container.querySelector(".level-two-falling-ornament")
    ).toBeNull()
  })

  it("starts a server-predicted center hit and removes it at animation end", async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"))
    const { snapshot, levelTwo } = makeSnapshotAndLevelTwo()
    levelTwo.teamsById["team-a"].decoratorPlayerId = "alice"
    levelTwo.teamsById["team-a"].tree.positionX = 50
    levelTwo.teamsById["team-a"].tree.mode = LevelTwoTreeMode.PLANTED

    const onDecoratorAction = vi.fn().mockResolvedValue({
      action: LevelTwoDecoratorActionType.DROP,
      activeDrops: [
        {
          dropId: "drop-immediate",
          kind: LevelTwoOrnamentKind.STANDARD,
          targetX: 50,
          points: 10,
          startedAt: "2026-01-01T00:00:00.000Z",
          landed: true,
        },
      ],
      landed: true,
      award: 10,
      levelTwoPoints: 0,
      teamScore: 0,
    })

    const view = render(
      <LevelTwoGameplayScreen
        snapshot={snapshot}
        identity={TEST_FIXTURES.identity}
        levelTwo={levelTwo}
        serverOffsetMs={0}
        mutationError={null}
        onPlanterAction={vi.fn().mockResolvedValue(null)}
        onDecoratorAction={onDecoratorAction}
      />
    )

    screen.getByRole("button", { name: "Drop Standard" }).click()

    expect(onDecoratorAction).toHaveBeenCalledWith({
      action: LevelTwoDecoratorActionType.DROP,
      kind: LevelTwoOrnamentKind.STANDARD,
      targetX: 50,
    })

    levelTwo.teamsById["team-a"].activeDrops = [
      {
        dropId: "drop-immediate",
        kind: LevelTwoOrnamentKind.STANDARD,
        targetX: 50,
        points: 10,
        startedAt: "2026-01-01T00:00:00.000Z",
        landed: true,
      },
    ]
    view.rerender(
      <LevelTwoGameplayScreen
        snapshot={snapshot}
        identity={TEST_FIXTURES.identity}
        levelTwo={levelTwo}
        serverOffsetMs={0}
        mutationError={null}
        onPlanterAction={vi.fn().mockResolvedValue(null)}
        onDecoratorAction={onDecoratorAction}
      />
    )

    expect(
      view.container.querySelector(".level-two-falling-ornament")
    ).not.toBeNull()

    const hitOrnament = view.container.querySelector(
      ".level-two-ornament-fall-hit"
    ) as HTMLElement | null
    expect(hitOrnament).not.toBeNull()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(300)
    })

    expect(
      view.container.querySelector(".level-two-falling-ornament")
    ).toBeNull()
    expect(
      view.container.querySelector(".level-two-falling-ornament-hit")
    ).toBeNull()
  })

  describe("when the mobile planter controls are shown", () => {
    let left: HTMLElement
    let right: HTMLElement
    let plant: HTMLElement

    beforeEach(() => {
      const { snapshot, levelTwo } = makeSnapshotAndLevelTwo()
      levelTwo.teamsById["team-a"].planterPlayerId = "alice"

      render(
        <LevelTwoGameplayScreen
          snapshot={snapshot}
          identity={TEST_FIXTURES.identity}
          levelTwo={levelTwo}
          serverOffsetMs={0}
          mutationError={null}
          onPlanterAction={vi.fn()}
          onDecoratorAction={vi.fn()}
        />
      )
      left = screen.getByRole("button", { name: "Move Left" })
      right = screen.getByRole("button", { name: "Move Right" })
      plant = screen.getByRole("button", { name: "Plant" })
    })

    it("uses one sticky row", () => {
      expect(left.parentElement?.className).toContain("sticky")
      expect(left.parentElement?.className).toContain(
        "grid-cols-[3rem_3rem_minmax(0,1fr)]"
      )
    })

    it("keeps arrow buttons compact and full-height", () => {
      expect(left.className).toContain("w-full")
      expect(right.className).toContain("w-full")
    })

    it("uses a smaller Plant action", () => {
      expect(plant.className).toContain("text-xs")
    })
  })

  describe("when the mobile decorator controls are shown", () => {
    let standard: HTMLElement
    let expensive: HTMLElement

    beforeEach(() => {
      const { snapshot, levelTwo } = makeSnapshotAndLevelTwo()
      levelTwo.teamsById["team-a"].decoratorPlayerId = "alice"

      render(
        <LevelTwoGameplayScreen
          snapshot={snapshot}
          identity={TEST_FIXTURES.identity}
          levelTwo={levelTwo}
          serverOffsetMs={0}
          mutationError={null}
          onPlanterAction={vi.fn()}
          onDecoratorAction={vi.fn()}
        />
      )
      standard = screen.getByRole("button", { name: "Drop Standard" })
      expensive = screen.getByRole("button", { name: "Drop Expensive" })
    })

    it("uses one sticky row", () => {
      expect(standard.parentElement?.className).toContain("sticky")
      expect(standard.parentElement?.className).toContain("grid-cols-2")
    })

    it("keeps both ornament actions in the same row", () => {
      expect(expensive.parentElement).toBe(standard.parentElement)
    })
  })

  it("hides the reserved ornament status row on mobile", () => {
    const { snapshot, levelTwo } = makeSnapshotAndLevelTwo()

    render(
      <LevelTwoGameplayScreen
        snapshot={snapshot}
        identity={TEST_FIXTURES.identity}
        levelTwo={levelTwo}
        serverOffsetMs={0}
        mutationError={null}
        onPlanterAction={vi.fn()}
        onDecoratorAction={vi.fn()}
      />
    )

    expect(
      screen.getByRole("status", { name: "Ornament status", hidden: true })
        .className
    ).toContain("hidden")
  })

  it("keeps a reserved full-width ornament status slot above the controls", () => {
    const { snapshot, levelTwo } = makeSnapshotAndLevelTwo()
    levelTwo.teamsById["team-a"].decoratorPlayerId = "alice"

    render(
      <LevelTwoGameplayScreen
        snapshot={snapshot}
        identity={TEST_FIXTURES.identity}
        levelTwo={levelTwo}
        serverOffsetMs={0}
        mutationError={null}
        onPlanterAction={vi.fn().mockResolvedValue(null)}
        onDecoratorAction={vi.fn().mockResolvedValue(null)}
      />
    )

    const status = screen.getByRole("status", { name: "Ornament status" })
    expect(status.className).toContain("min-h-14")
    expect(status.className).toContain("w-full")
  })

  it("starts Plant server-validated when the tree is movable", () => {
    const { snapshot, levelTwo } = makeSnapshotAndLevelTwo()
    levelTwo.teamsById["team-a"].planterPlayerId = "alice"
    levelTwo.teamsById["team-a"].tree.positionX = 20
    const onPlanterAction = vi.fn().mockResolvedValue(null)

    render(
      <LevelTwoGameplayScreen
        snapshot={snapshot}
        identity={TEST_FIXTURES.identity}
        levelTwo={levelTwo}
        serverOffsetMs={0}
        mutationError={null}
        onPlanterAction={onPlanterAction}
        onDecoratorAction={vi.fn().mockResolvedValue(null)}
      />
    )

    const plantButton = screen.getByRole("button", { name: "Plant" })
    plantButton.click()
    plantButton.click()
    expect(onPlanterAction).toHaveBeenCalledTimes(2)
    expect(onPlanterAction).toHaveBeenCalledWith({
      action: LevelTwoPlanterActionType.PLANT,
    })
  })

  it("disables Plant and explains the start-line restriction", () => {
    const { snapshot, levelTwo } = makeSnapshotAndLevelTwo()

    render(
      <LevelTwoGameplayScreen
        snapshot={snapshot}
        identity={TEST_FIXTURES.identity}
        levelTwo={levelTwo}
        serverOffsetMs={0}
        mutationError={null}
        onPlanterAction={vi.fn()}
        onDecoratorAction={vi.fn()}
      />
    )

    expect(
      screen.getByRole("button", { name: "Plant" }).getAttribute("disabled")
    ).not.toBeNull()
    expect(
      screen.getAllByText(
        "Move the tree away from the left edge, then press Plant."
      )[0]
    ).toBeTruthy()
  })
})
