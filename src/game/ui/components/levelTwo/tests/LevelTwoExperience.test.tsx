import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import type { GameReadResponse } from "@/contracts/game/api/data/game"
import type { LobbyIdentity } from "@/game/ui/state/hooks/lobby/useLobbyController"
import {
  LevelTwoDogStatus,
  LevelTwoTreeMode,
} from "@/contracts/game/api/data/levelTwo"
import { LevelTwoExperience } from "@/game/ui/components/levelTwo/LevelTwoExperience"

vi.mock("@/game/ui/state/hooks/levelTwo/useLevelTwoController", () => ({
  useLevelTwoController: () => ({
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
  }),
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
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it("renders role instructions during instructions", () => {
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

    expect(screen.getByText("Choose your team roles")).toBeTruthy()
  })

  it("renders the recap when the round is complete", () => {
    render(
      <LevelTwoExperience
        gameId="game-1"
        snapshot={makeSnapshot("level_complete")}
        identity={TEST_FIXTURES.identity}
      />
    )

    expect(screen.getByText("Tree Decorating Recap")).toBeTruthy()
  })
})
