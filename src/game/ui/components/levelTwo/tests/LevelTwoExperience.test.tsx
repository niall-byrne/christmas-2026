import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { GameReadResponse } from "@/contracts/game/api/data/game"
import type { LobbyIdentity } from "@/game/ui/state/hooks/lobby/useLobbyController"
import {
  LevelTwoDogStatus,
  LevelTwoTreeMode,
} from "@/contracts/game/api/data/levelTwo"
import { LevelTwoExperience } from "@/game/ui/components/levelTwo/LevelTwoExperience"

const useLevelTwoControllerMock = vi.hoisted(() => vi.fn())

vi.mock("@/game/ui/state/hooks/levelTwo/useLevelTwoController", () => ({
  useLevelTwoController: useLevelTwoControllerMock,
}))
vi.mock("@/game/ui/components/lobby/screens/LobbyUnavailableScreen", () => ({
  LobbyUnavailableScreen: ({ onRetry }: { onRetry: () => void }) => (
    <button onClick={onRetry}>Unavailable Retry</button>
  ),
}))
vi.mock("@/game/ui/components/lobby/screens/LobbyRecoveryScreen", () => ({
  LobbyRecoveryScreen: ({ onRetry }: { onRetry: () => void }) => (
    <button onClick={onRetry}>Recovery Retry</button>
  ),
}))

const TEST_FIXTURES = {
  identity: {
    playerId: "alice",
    name: "Alice",
    teamId: "team-a",
  } as LobbyIdentity,
}

function makeSnapshot(
  roundStatus: "level_instructions" | "level_in_progress" | "level_complete"
): GameReadResponse {
  return {
    game: {
      gameId: "game-1",
      name: "Test Game",
      revision: 1,
      createdAt: "2026-01-01T00:00:00.000Z",
      currentLevel: 2,
      recipients: [],
    },
    teams: [{ teamId: "team-a", name: "Team A", color: "red", score: 0 }],
    players: [{ playerId: "alice", name: "Alice", teamId: "team-a" }],
    lobby: { readinessByPlayerId: { alice: false } },
    levels: {
      2: {
        roundStatus,
        roundStartedAt:
          roundStatus === "level_instructions"
            ? null
            : "2026-01-01T00:00:00.000Z",
        roundEndsAt:
          roundStatus === "level_instructions"
            ? null
            : "2026-01-01T00:02:00.000Z",
        completedAt:
          roundStatus === "level_complete" ? "2026-01-01T00:02:00.000Z" : null,
        readinessByPlayerId: { alice: false },
        teamsById: {
          "team-a": {
            planterPlayerId: "alice",
            decoratorPlayerId: "alice",
            levelTwoPoints: 0,
            remainingExpensiveOrnaments: 4,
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
}

describe("LevelTwoExperience", () => {
  beforeEach(() => {
    useLevelTwoControllerMock.mockReturnValue({
      inFlight: false,
      mutationError: null,
      serverOffsetMs: 0,
      snapshotError: false,
      terminalError: null,
      setReadyForRound: vi.fn(),
      waitForRound: vi.fn(),
      selectRole: vi.fn(),
      deselectRole: vi.fn(),
      runPlanterAction: vi.fn(),
      runDecoratorAction: vi.fn(),
      finishLevelTwo: vi.fn(),
      retryTerminal: vi.fn(),
    })
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  describe("during instructions", () => {
    beforeEach(() => {
      vi.stubGlobal(
        "Image",
        class {
          onload: (() => void) | null = null
          onerror: (() => void) | null = null
          set src(_value: string) {
            queueMicrotask(() => this.onload?.())
          }
        }
      )
      render(
        <LevelTwoExperience
          gameId="game-1"
          snapshot={makeSnapshot("level_instructions")}
          identity={TEST_FIXTURES.identity}
        />
      )
    })

    it("renders role instructions", () => {
      expect(screen.getByText("Christmas Tree Decoration")).toBeTruthy()
    })
  })

  describe("when the round is complete", () => {
    beforeEach(() => {
      render(
        <LevelTwoExperience
          gameId="game-1"
          snapshot={makeSnapshot("level_complete")}
          identity={TEST_FIXTURES.identity}
        />
      )
    })

    it("renders the recap", () => {
      expect(screen.getByText("Tree Decorating Recap")).toBeTruthy()
    })
  })

  describe("during an active round", () => {
    beforeEach(() => {
      render(
        <LevelTwoExperience
          gameId="game-1"
          snapshot={makeSnapshot("level_in_progress")}
          identity={TEST_FIXTURES.identity}
        />
      )
    })

    it("renders the gameplay screen", () => {
      expect(screen.getByText(/Playing as:/)).toBeTruthy()
    })
  })

  describe("when snapshot synchronization fails", () => {
    beforeEach(() => {
      useLevelTwoControllerMock.mockReturnValue({
        inFlight: false,
        mutationError: null,
        serverOffsetMs: 0,
        snapshotError: true,
        terminalError: null,
        setReadyForRound: vi.fn(),
        waitForRound: vi.fn(),
        selectRole: vi.fn(),
        deselectRole: vi.fn(),
        runPlanterAction: vi.fn(),
        runDecoratorAction: vi.fn(),
        finishLevelTwo: vi.fn(),
        retryTerminal: vi.fn(),
      })
      render(
        <LevelTwoExperience
          gameId="game-1"
          snapshot={makeSnapshot("level_instructions")}
          identity={TEST_FIXTURES.identity}
        />
      )
    })

    it("renders recovery", () => {
      expect(
        screen.getByRole("button", { name: "Recovery Retry" })
      ).toBeTruthy()
    })
  })

  describe("for a terminal room error", () => {
    beforeEach(() => {
      useLevelTwoControllerMock.mockReturnValue({
        inFlight: false,
        mutationError: null,
        serverOffsetMs: 0,
        snapshotError: false,
        terminalError: "not-found",
        setReadyForRound: vi.fn(),
        waitForRound: vi.fn(),
        selectRole: vi.fn(),
        deselectRole: vi.fn(),
        runPlanterAction: vi.fn(),
        runDecoratorAction: vi.fn(),
        finishLevelTwo: vi.fn(),
        retryTerminal: vi.fn(),
      })
      render(
        <LevelTwoExperience
          gameId="game-1"
          snapshot={makeSnapshot("level_instructions")}
          identity={TEST_FIXTURES.identity}
        />
      )
    })

    it("renders unavailable", () => {
      expect(
        screen.getByRole("button", { name: "Unavailable Retry" })
      ).toBeTruthy()
    })
  })

  describe("when level data is missing", () => {
    beforeEach(() => {
      const snapshot = makeSnapshot("level_instructions")
      snapshot.levels = {}
      render(
        <LevelTwoExperience
          gameId="game-1"
          snapshot={snapshot}
          identity={TEST_FIXTURES.identity}
        />
      )
    })

    it("renders instructions", () => {
      expect(screen.getByText("Christmas Tree Decoration")).toBeTruthy()
    })
  })
})
