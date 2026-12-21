import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { GameReadResponse } from "@/contracts/game/api/data/game"
import type { LobbyIdentity } from "@/game/ui/state/hooks/lobby/useLobbyController"
import { LevelOneExperience } from "@/game/ui/components/levelOne/LevelOneExperience"

const useLevelOneControllerMock = vi.hoisted(() => vi.fn())
const useLevelOneReadyMock = vi.hoisted(() => vi.fn())

vi.mock("@/game/ui/state/hooks/levelOne/useLevelOneController", () => ({
  useLevelOneController: useLevelOneControllerMock,
}))
vi.mock("@/game/ui/state/hooks/levelOne/useLevelOneReady", () => ({
  useLevelOneReady: useLevelOneReadyMock,
}))
vi.mock("@/game/ui/components/messages/GameMessageToastStack", () => ({
  GameMessageToastStack: () => <div>Messages</div>,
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
vi.mock(
  "@/game/ui/components/levelOne/screens/LevelOneInstructionsScreen",
  () => ({
    LevelOneInstructionsScreen: () => <div>Instructions</div>,
  })
)
vi.mock("@/game/ui/components/levelOne/screens/LevelOneGameplayScreen", () => ({
  LevelOneGameplayScreen: () => <div>Gameplay</div>,
}))
vi.mock("@/game/ui/components/levelOne/screens/LevelOneRecapScreen", () => ({
  LevelOneRecapScreen: () => <div>Recap</div>,
}))

describe("LevelOneExperience", () => {
  afterEach(cleanup)

  const identity: LobbyIdentity = {
    playerId: "player-1",
    name: "Alice",
    teamId: "team-1",
  }

  const snapshot: GameReadResponse = {
    game: {
      gameId: "game-1",
      name: "Game",
      revision: 1,
      createdAt: "2026-12-12T12:00:00.000Z",
      currentLevel: 1,
      recipients: [],
    },
    teams: [],
    players: [identity],
    lobby: { readinessByPlayerId: {} },
    levels: {
      1: {
        roundStatus: "level_instructions",
        roundStartedAt: null,
        roundEndsAt: null,
        players: {},
        readinessByPlayerId: { "player-1": false },
        passedLyricsByTeamId: {},
        passedAnyByTeamId: {},
        completedAt: null,
        completionBonusAwardedByTeamId: {},
      },
    },
  }

  beforeEach(() => {
    useLevelOneReadyMock.mockReturnValue({
      ready: false,
      setReadyForRound: vi.fn(),
      waitForRound: vi.fn(),
    })
  })

  describe.each([
    { terminalError: "unauthorized" as const, label: "unauthorized" },
    { terminalError: "not-found" as const, label: "not-found" },
  ])("for a $label terminal snapshot", ({ terminalError }) => {
    beforeEach(() => {
      useLevelOneControllerMock.mockReturnValue({
        terminalError,
        retryTerminal: vi.fn(),
        inFlight: false,
        mutationError: null,
        setReadyForRound: vi.fn(),
        waitForRound: vi.fn(),
        finishLevelOne: vi.fn(),
        drawNextLyric: vi.fn(),
        passLyric: vi.fn(),
        answerLyric: vi.fn(),
        serverOffsetMs: 0,
      })
      render(
        <LevelOneExperience
          gameId="game-1"
          snapshot={snapshot}
          identity={identity}
        />
      )
    })

    it("renders unavailable retry", () => {
      expect(
        screen.getByRole("button", { name: "Unavailable Retry" })
      ).toBeTruthy()
    })
  })

  describe("for a normal instructions snapshot", () => {
    beforeEach(() => {
      useLevelOneControllerMock.mockReturnValue({
        snapshotError: false,
        terminalError: null,
        retryTerminal: vi.fn(),
        inFlight: false,
        mutationError: null,
        setReadyForRound: vi.fn(),
        waitForRound: vi.fn(),
        finishLevelOne: vi.fn(),
        drawNextLyric: vi.fn(),
        passLyric: vi.fn(),
        answerLyric: vi.fn(),
        serverOffsetMs: 0,
      })
      render(
        <LevelOneExperience
          gameId="game-1"
          snapshot={snapshot}
          identity={identity}
        />
      )
    })

    it("renders instructions", () => {
      expect(screen.getByText("Instructions")).toBeTruthy()
    })
  })

  describe("when snapshot synchronization fails", () => {
    beforeEach(() => {
      useLevelOneControllerMock.mockReturnValue({
        snapshotError: true,
        terminalError: null,
        retryTerminal: vi.fn(),
        inFlight: false,
        mutationError: null,
        setReadyForRound: vi.fn(),
        waitForRound: vi.fn(),
        finishLevelOne: vi.fn(),
        drawNextLyric: vi.fn(),
        passLyric: vi.fn(),
        answerLyric: vi.fn(),
        serverOffsetMs: 0,
      })
      render(
        <LevelOneExperience
          gameId="game-1"
          snapshot={snapshot}
          identity={identity}
        />
      )
    })

    it("renders the recovery screen", () => {
      expect(
        screen.getByRole("button", { name: "Recovery Retry" })
      ).toBeTruthy()
    })
  })

  describe("when level data is missing", () => {
    beforeEach(() => {
      useLevelOneControllerMock.mockReturnValue({
        snapshotError: false,
        terminalError: null,
        retryTerminal: vi.fn(),
        inFlight: false,
        mutationError: null,
        setReadyForRound: vi.fn(),
        waitForRound: vi.fn(),
        finishLevelOne: vi.fn(),
        drawNextLyric: vi.fn(),
        passLyric: vi.fn(),
        answerLyric: vi.fn(),
        serverOffsetMs: 0,
      })
      render(
        <LevelOneExperience
          gameId="game-1"
          snapshot={{ ...snapshot, levels: {} }}
          identity={identity}
        />
      )
    })

    it("renders instructions", () => {
      expect(screen.getByText("Instructions")).toBeTruthy()
    })
  })

  describe("for an active round", () => {
    beforeEach(() => {
      useLevelOneControllerMock.mockReturnValue({
        snapshotError: false,
        terminalError: null,
        retryTerminal: vi.fn(),
        inFlight: false,
        mutationError: null,
        setReadyForRound: vi.fn(),
        waitForRound: vi.fn(),
        finishLevelOne: vi.fn(),
        drawNextLyric: vi.fn(),
        passLyric: vi.fn(),
        answerLyric: vi.fn(),
        serverOffsetMs: 0,
      })
      const activeSnapshot: GameReadResponse = {
        ...snapshot,
        levels: {
          1: { ...snapshot.levels[1]!, roundStatus: "level_in_progress" },
        },
      }
      render(
        <LevelOneExperience
          gameId="game-1"
          snapshot={activeSnapshot}
          identity={identity}
        />
      )
    })

    it("renders gameplay", () => {
      expect(screen.getByText("Gameplay")).toBeTruthy()
    })
  })

  describe("when level one is complete", () => {
    beforeEach(() => {
      useLevelOneControllerMock.mockReturnValue({
        snapshotError: false,
        terminalError: null,
        retryTerminal: vi.fn(),
        inFlight: false,
        mutationError: null,
        setReadyForRound: vi.fn(),
        waitForRound: vi.fn(),
        finishLevelOne: vi.fn(),
        drawNextLyric: vi.fn(),
        passLyric: vi.fn(),
        answerLyric: vi.fn(),
        serverOffsetMs: 0,
      })
      const completeSnapshot: GameReadResponse = {
        ...snapshot,
        levels: {
          1: { ...snapshot.levels[1]!, roundStatus: "level_complete" },
        },
      }
      render(
        <LevelOneExperience
          gameId="game-1"
          snapshot={completeSnapshot}
          identity={identity}
        />
      )
    })

    it("renders the recap", () => {
      expect(screen.getByText("Recap")).toBeTruthy()
    })
  })
})
