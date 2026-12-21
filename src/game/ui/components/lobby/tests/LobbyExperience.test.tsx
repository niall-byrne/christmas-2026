import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { GameReadResponse } from "@/contracts/game/api/data/game"
import {
  LevelTwoDogStatus,
  LevelTwoTreeMode,
} from "@/contracts/game/api/data/levelTwo"
import { LobbyExperience } from "@/game/ui/components/lobby/LobbyExperience"

const useLobbyExperienceControllerMock = vi.hoisted(() => vi.fn())
const callbackMocks = vi.hoisted(() => ({
  setPassword: vi.fn(),
  submitPassword: vi.fn(),
  run: vi.fn(),
  retry: vi.fn(),
  claimName: vi.fn(),
  joinTeam: vi.fn(),
  setSelectedTeamId: vi.fn(),
  setConfirmLeaveTeam: vi.fn(),
  setCreateOpen: vi.fn(),
  setSelectedPlayerId: vi.fn(),
  setConfirmRemoval: vi.fn(),
  setConfirmRetract: vi.fn(),
  setConfirmLeaveGame: vi.fn(),
  leaveSelectedTeam: vi.fn(),
  approveSelectedRemoval: vi.fn(),
  retractSelectedRemoval: vi.fn(),
  handleReadiness: vi.fn(),
  leaveGame: vi.fn(),
}))
vi.mock("@/game/ui/state/hooks/lobby/useLobbyExperienceController", () => ({
  useLobbyExperienceController: useLobbyExperienceControllerMock,
}))

vi.mock("@/game/ui/components/lobby/screens/LobbyLoadingScreen", () => ({
  LobbyLoadingScreen: () => <div data-testid="loading" />,
}))
vi.mock("@/game/ui/components/lobby/screens/LobbyUnavailableScreen", () => ({
  LobbyUnavailableScreen: () => <div data-testid="unavailable" />,
}))
vi.mock("@/game/ui/components/lobby/screens/LobbyPasswordScreen", () => ({
  LobbyPasswordScreen: ({
    onSubmit,
    onPasswordChange,
  }: {
    onSubmit: () => void
    onPasswordChange: (value: string) => void
  }) => (
    <div data-testid="password">
      <button onClick={onSubmit}>Submit password</button>
      <button onClick={() => onPasswordChange("secret")}>
        Change password
      </button>
    </div>
  ),
}))
vi.mock("@/game/ui/components/lobby/screens/LobbyRecoveryScreen", () => ({
  LobbyRecoveryScreen: ({ onRetry }: { onRetry: () => void }) => (
    <div data-testid="recovery">
      <button onClick={onRetry}>Retry recovery</button>
    </div>
  ),
}))
vi.mock("@/game/ui/components/lobby/screens/LobbyStartedScreen", () => ({
  LobbyStartedScreen: () => <div data-testid="started" />,
}))
vi.mock("@/game/ui/components/levelOne/LevelOneExperience", () => ({
  LevelOneExperience: () => <div data-testid="level-one" />,
}))
vi.mock("@/game/ui/components/levelTwo/LevelTwoExperience", () => ({
  LevelTwoExperience: () => <div data-testid="level-two" />,
}))
vi.mock("@/game/ui/components/levelThree/LevelThreeExperience", () => ({
  LevelThreeExperience: () => <div data-testid="level-three" />,
}))
vi.mock("@/game/ui/components/lobby/screens/LobbyClaimScreen", () => ({
  LobbyClaimScreen: ({ onClaim }: { onClaim: (name: string) => void }) => (
    <div data-testid="claim">
      <button onClick={() => onClaim("Sam")}>Claim Sam</button>
    </div>
  ),
}))
vi.mock("@/game/ui/components/lobby/screens/LobbyTeamScreen", () => ({
  LobbyTeamScreen: ({
    onBack,
    onPlayer,
    onConfirmLeave,
  }: {
    onBack: () => void
    onPlayer: (id: string) => void
    onConfirmLeave: () => void
  }) => (
    <div data-testid="team">
      <button onClick={onBack}>Team back</button>
      <button onClick={() => onPlayer("m1n2b3v4c5x6z7l8k9j0h1g2")}>
        Team player
      </button>
      <button onClick={onConfirmLeave}>Confirm leave team</button>
    </div>
  ),
}))
vi.mock("@/game/ui/components/lobby/screens/LobbyPlayerDetailsScreen", () => ({
  LobbyPlayerDetailsScreen: ({
    onBack,
    onApproveRemoval,
    onRetractRemoval,
    onConfirmLeaveTeam,
  }: {
    onBack: () => void
    onApproveRemoval: () => void
    onRetractRemoval: () => void
    onConfirmLeaveTeam: () => void
  }) => (
    <div data-testid="player">
      <button onClick={onBack}>Player back</button>
      <button onClick={onApproveRemoval}>Approve removal</button>
      <button onClick={onRetractRemoval}>Retract removal</button>
      <button onClick={onConfirmLeaveTeam}>Confirm player leave team</button>
    </div>
  ),
}))
vi.mock("@/game/ui/components/lobby/screens/LobbyReadyScreen", () => ({
  LobbyReadyScreen: ({
    overview,
    onReadiness,
    onOpenLeaveGame,
    onConfirmLeaveGame,
  }: {
    overview: {
      onCreateTeam: () => void
      onJoinTeam: (id: string) => void
      onClaim: (name: string) => void
    }
    onReadiness: () => void
    onOpenLeaveGame: () => void
    onConfirmLeaveGame: () => void
  }) => (
    <div data-testid="ready">
      <button onClick={onReadiness}>Readiness</button>
      <button onClick={overview.onCreateTeam}>Create team overview</button>
      <button onClick={onOpenLeaveGame}>Leave game overview</button>
      <button onClick={() => overview.onJoinTeam("team-1")}>
        Join team overview
      </button>
      <button onClick={() => overview.onClaim("Sam")}>Claim overview</button>
      <button onClick={onConfirmLeaveGame}>Confirm leave game</button>
    </div>
  ),
}))

describe("LobbyExperience", () => {
  const TEST_FIXTURES = {
    gameId: "a1b2c3d4e5f6g7h8i9j0k1l2",
    playerId: "m1n2b3v4c5x6z7l8k9j0h1g2",
    teamId: "z9y8x7w6v5u4t3s2r1q0p9o8",
  } as const

  function snapshot(options?: {
    currentLevel?: GameReadResponse["game"]["currentLevel"]
  }): GameReadResponse {
    const currentLevel = options?.currentLevel ?? 0
    const base = {
      teams: [
        {
          teamId: TEST_FIXTURES.teamId,
          name: "North",
          color: "#991b1b",
          score: 0,
        },
      ],
      players: [
        {
          playerId: TEST_FIXTURES.playerId,
          name: "Alex",
          teamId: TEST_FIXTURES.teamId,
        },
      ],
      lobby: { readinessByPlayerId: { [TEST_FIXTURES.playerId]: true } },
      levels: {},
    }
    if (currentLevel === 3) {
      return {
        ...base,
        game: {
          gameId: TEST_FIXTURES.gameId,
          name: "Lobby",
          currentLevel: 3,
          revision: 3,
          createdAt: "2026-12-12T00:00:00.000Z",
          recipients: ["Alex", "Sam"],
          completion: {
            bonusCard: "Gold Crown",
            cards: [],
            teamStandings: [
              {
                teamId: TEST_FIXTURES.teamId,
                name: "North",
                color: "#991b1b",
                score: 0,
                rank: 1,
                isWinner: true,
              },
            ],
            bonusCardWinner: { teamIds: [TEST_FIXTURES.teamId] },
          },
        },
        levels: {
          1: {
            roundStatus: "level_complete",
            roundStartedAt: "2026-12-12T19:00:00.000Z",
            roundEndsAt: "2026-12-12T19:02:00.000Z",
            completedAt: "2026-12-12T19:02:00.000Z",
            readinessByPlayerId: { [TEST_FIXTURES.playerId]: false },
            players: {
              [TEST_FIXTURES.playerId]: {
                activeLyric: null,
                passedQueue: [],
                answeredLyricIds: [],
              },
            },
            passedLyricsByTeamId: { [TEST_FIXTURES.teamId]: [] },
            passedAnyByTeamId: { [TEST_FIXTURES.teamId]: false },
            completionBonusAwardedByTeamId: {
              [TEST_FIXTURES.teamId]: false,
            },
          },
          2: {
            roundStatus: "level_complete",
            roundStartedAt: "2026-12-12T21:00:00.000Z",
            roundEndsAt: "2026-12-12T21:02:00.000Z",
            completedAt: "2026-12-12T21:02:00.000Z",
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
    return {
      ...base,
      game: {
        gameId: TEST_FIXTURES.gameId,
        name: "Lobby",
        currentLevel,
        revision: 3,
        createdAt: "2026-12-12T00:00:00.000Z",
        recipients: ["Alex", "Sam"],
      },
    }
  }

  function lobbyResult(options?: {
    view?: string
    snapshot?: GameReadResponse | null
    selectedTeam?: object | null
    selectedPlayer?: object | null
    identity?: object | null
  }) {
    const currentSnapshot =
      options && "snapshot" in options ? options.snapshot : snapshot()
    return {
      controller: {
        view: options?.view ?? "ready",
        passwordError: null,
        mutationError: null,
        availableNames: ["Sam"],
        countdown: null,
        countdownAnnouncement: "",
        retry: callbackMocks.retry,
        claimName: callbackMocks.claimName,
        joinTeam: callbackMocks.joinTeam,
      },
      snapshot: currentSnapshot,
      identity:
        options && "identity" in options
          ? options.identity
          : {
              playerId: TEST_FIXTURES.playerId,
              name: "Alex",
              teamId: TEST_FIXTURES.teamId,
            },
      displayPlayers:
        currentSnapshot?.players.map((player) => ({
          ...player,
          ready: true,
        })) ?? [],
      selectedTeam: options?.selectedTeam ?? null,
      selectedPlayer: options?.selectedPlayer ?? null,
      localTeam: null,
      localPlayer: null,
      gameState: {
        setPassword: callbackMocks.setPassword,
        waitingOpen: false,
        confirmLeaveGame: false,
        setConfirmLeaveGame: callbackMocks.setConfirmLeaveGame,
      },
      teamState: {
        createOpen: false,
        confirmLeaveTeam: false,
        setSelectedTeamId: callbackMocks.setSelectedTeamId,
        setConfirmLeaveTeam: callbackMocks.setConfirmLeaveTeam,
        setCreateOpen: callbackMocks.setCreateOpen,
      },
      playerState: {
        setSelectedPlayerId: callbackMocks.setSelectedPlayerId,
        confirmRemoval: false,
        confirmRetract: false,
        setConfirmRemoval: callbackMocks.setConfirmRemoval,
        setConfirmRetract: callbackMocks.setConfirmRetract,
      },
      action: { inFlight: false, run: callbackMocks.run },
      removalVote: {
        status: null,
        loading: false,
        statusError: null,
        refresh: vi.fn(),
      },
      submitPassword: callbackMocks.submitPassword,
      handleReadiness: callbackMocks.handleReadiness,
      submitCreateTeam: vi.fn(),
      leaveSelectedTeam: callbackMocks.leaveSelectedTeam,
      leaveGame: callbackMocks.leaveGame,
      clearReadiness: vi.fn(),
      approveSelectedRemoval: callbackMocks.approveSelectedRemoval,
      retractSelectedRemoval: callbackMocks.retractSelectedRemoval,
    }
  }

  beforeEach(() => {
    for (const mock of Object.values(callbackMocks)) mock.mockReset()
    callbackMocks.run.mockImplementation(async (operation: () => unknown) =>
      operation()
    )
    useLobbyExperienceControllerMock.mockReturnValue(lobbyResult())
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it("renders the loading screen while lobby data loads", () => {
    useLobbyExperienceControllerMock.mockReturnValue(
      lobbyResult({ view: "loading" })
    )
    render(
      <LobbyExperience gameId={TEST_FIXTURES.gameId} initialPassword={null} />
    )
    expect(screen.getByTestId("loading")).toBeTruthy()
  })

  it("renders the unavailable screen for an unavailable room", () => {
    useLobbyExperienceControllerMock.mockReturnValue(
      lobbyResult({ view: "unavailable" })
    )
    render(
      <LobbyExperience gameId={TEST_FIXTURES.gameId} initialPassword={null} />
    )
    expect(screen.getByTestId("unavailable")).toBeTruthy()
  })

  it("renders the password screen for an unauthorized room", () => {
    useLobbyExperienceControllerMock.mockReturnValue(
      lobbyResult({ view: "password" })
    )
    render(
      <LobbyExperience gameId={TEST_FIXTURES.gameId} initialPassword={null} />
    )
    expect(screen.getByTestId("password")).toBeTruthy()
  })

  it("renders the recovery screen for missing or unsynchronized state", () => {
    useLobbyExperienceControllerMock.mockReturnValue(
      lobbyResult({ snapshot: null, view: "sync-error" })
    )
    render(
      <LobbyExperience gameId={TEST_FIXTURES.gameId} initialPassword={null} />
    )
    expect(screen.getByTestId("recovery")).toBeTruthy()
  })

  it("renders the Level One experience after the lobby advances", () => {
    useLobbyExperienceControllerMock.mockReturnValue(
      lobbyResult({ snapshot: snapshot({ currentLevel: 1 }) })
    )
    render(
      <LobbyExperience gameId={TEST_FIXTURES.gameId} initialPassword={null} />
    )
    expect(screen.getByTestId("level-one")).toBeTruthy()
  })

  it("renders the Level Two experience after the lobby advances", () => {
    useLobbyExperienceControllerMock.mockReturnValue(
      lobbyResult({ snapshot: snapshot({ currentLevel: 2 }) })
    )
    render(
      <LobbyExperience gameId={TEST_FIXTURES.gameId} initialPassword={null} />
    )
    expect(screen.getByTestId("level-two")).toBeTruthy()
  })

  it("renders the Level Three Game Over experience after the game completes", () => {
    useLobbyExperienceControllerMock.mockReturnValue(
      lobbyResult({ snapshot: snapshot({ currentLevel: 3 }) })
    )
    render(
      <LobbyExperience gameId={TEST_FIXTURES.gameId} initialPassword={null} />
    )
    expect(screen.getByTestId("level-three")).toBeTruthy()
  })

  it("renders the claim screen for an unclaimed player", () => {
    useLobbyExperienceControllerMock.mockReturnValue(
      lobbyResult({ view: "claim" })
    )
    render(
      <LobbyExperience gameId={TEST_FIXTURES.gameId} initialPassword={null} />
    )
    expect(screen.getByTestId("claim")).toBeTruthy()
  })

  it("renders the team screen when a team is selected", () => {
    useLobbyExperienceControllerMock.mockReturnValue(
      lobbyResult({
        selectedTeam: {
          teamId: TEST_FIXTURES.teamId,
          name: "North",
          color: "#991b1b",
          score: 0,
        },
      })
    )
    render(
      <LobbyExperience gameId={TEST_FIXTURES.gameId} initialPassword={null} />
    )
    expect(screen.getByTestId("team")).toBeTruthy()
  })

  it("renders the player details screen when a player is selected", () => {
    useLobbyExperienceControllerMock.mockReturnValue(
      lobbyResult({
        selectedPlayer: {
          player: {
            playerId: TEST_FIXTURES.playerId,
            name: "Alex",
            teamId: TEST_FIXTURES.teamId,
          },
          team: {
            teamId: TEST_FIXTURES.teamId,
            name: "North",
            color: "#991b1b",
            score: 0,
          },
        },
      })
    )
    render(
      <LobbyExperience gameId={TEST_FIXTURES.gameId} initialPassword={null} />
    )
    expect(screen.getByTestId("player")).toBeTruthy()
  })

  describe("when password submission is available", () => {
    beforeEach(() => {
      useLobbyExperienceControllerMock.mockReturnValue(
        lobbyResult({ view: "password" })
      )
      render(
        <LobbyExperience gameId={TEST_FIXTURES.gameId} initialPassword={null} />
      )
    })

    it("changes the password value", () => {
      fireEvent.click(screen.getByRole("button", { name: "Change password" }))
      expect(callbackMocks.setPassword).toHaveBeenCalledWith("secret")
    })

    it("submits the password", () => {
      fireEvent.click(screen.getByRole("button", { name: "Submit password" }))
      expect(callbackMocks.submitPassword).toHaveBeenCalledOnce()
    })
  })

  describe("when recovery retry is available", () => {
    beforeEach(() => {
      useLobbyExperienceControllerMock.mockReturnValue(
        lobbyResult({ snapshot: null, view: "sync-error" })
      )
      render(
        <LobbyExperience gameId={TEST_FIXTURES.gameId} initialPassword={null} />
      )
    })

    it("runs recovery retry", () => {
      fireEvent.click(screen.getByRole("button", { name: "Retry recovery" }))
      expect(callbackMocks.run).toHaveBeenCalledWith(callbackMocks.retry)
    })
  })

  describe("when a name can be claimed", () => {
    beforeEach(() => {
      useLobbyExperienceControllerMock.mockReturnValue(
        lobbyResult({ view: "claim" })
      )
      render(
        <LobbyExperience gameId={TEST_FIXTURES.gameId} initialPassword={null} />
      )
    })
    it("claims the selected name", () => {
      fireEvent.click(screen.getByRole("button", { name: "Claim Sam" }))
      expect(callbackMocks.run).toHaveBeenCalledOnce()
      expect(callbackMocks.claimName).toHaveBeenCalledWith("Sam")
    })
  })

  describe("when a team is selected", () => {
    beforeEach(() => {
      useLobbyExperienceControllerMock.mockReturnValue(
        lobbyResult({ selectedTeam: snapshot().teams[0] })
      )
      render(
        <LobbyExperience gameId={TEST_FIXTURES.gameId} initialPassword={null} />
      )
    })
    it("opens team player details", () => {
      fireEvent.click(screen.getByRole("button", { name: "Team player" }))
      expect(callbackMocks.setSelectedPlayerId).toHaveBeenCalledWith(
        TEST_FIXTURES.playerId
      )
    })
  })

  describe("when a player is selected", () => {
    beforeEach(() => {
      useLobbyExperienceControllerMock.mockReturnValue(
        lobbyResult({
          selectedPlayer: {
            player: snapshot().players[0],
            team: snapshot().teams[0],
          },
        })
      )
      render(
        <LobbyExperience gameId={TEST_FIXTURES.gameId} initialPassword={null} />
      )
    })
    it("submits removal approval", () => {
      fireEvent.click(screen.getByRole("button", { name: "Approve removal" }))
      expect(callbackMocks.approveSelectedRemoval).toHaveBeenCalledWith(
        TEST_FIXTURES.playerId
      )
    })
  })

  describe("when team controls are used", () => {
    beforeEach(() => {
      useLobbyExperienceControllerMock.mockReturnValue(
        lobbyResult({ selectedTeam: snapshot().teams[0] })
      )
      render(
        <LobbyExperience gameId={TEST_FIXTURES.gameId} initialPassword={null} />
      )
    })

    it("returns to the lobby overview", () => {
      fireEvent.click(screen.getByRole("button", { name: "Team back" }))
      expect(callbackMocks.setSelectedTeamId).toHaveBeenCalledWith(null)
    })

    it("confirms leaving the team", () => {
      fireEvent.click(
        screen.getByRole("button", { name: "Confirm leave team" })
      )
      expect(callbackMocks.leaveSelectedTeam).toHaveBeenCalledWith(
        TEST_FIXTURES.teamId
      )
    })
  })

  describe("when player removal is retracted", () => {
    beforeEach(() => {
      useLobbyExperienceControllerMock.mockReturnValue(
        lobbyResult({
          selectedPlayer: {
            player: snapshot().players[0],
            team: snapshot().teams[0],
          },
        })
      )
      render(
        <LobbyExperience gameId={TEST_FIXTURES.gameId} initialPassword={null} />
      )
    })

    it("submits removal retraction", () => {
      fireEvent.click(screen.getByRole("button", { name: "Retract removal" }))
      expect(callbackMocks.retractSelectedRemoval).toHaveBeenCalledWith(
        TEST_FIXTURES.playerId
      )
    })
  })

  describe("when ready overview actions are used", () => {
    beforeEach(() => {
      useLobbyExperienceControllerMock.mockReturnValue(lobbyResult())
      render(
        <LobbyExperience gameId={TEST_FIXTURES.gameId} initialPassword={null} />
      )
    })

    it("opens team creation", () => {
      fireEvent.click(
        screen.getByRole("button", { name: "Create team overview" })
      )
      expect(callbackMocks.setCreateOpen).toHaveBeenCalledWith(true)
    })

    it("requests leaving the game", () => {
      fireEvent.click(
        screen.getByRole("button", { name: "Leave game overview" })
      )
      expect(callbackMocks.setConfirmLeaveGame).toHaveBeenCalledWith(true)
    })

    it("requests joining a team", () => {
      fireEvent.click(
        screen.getByRole("button", { name: "Join team overview" })
      )
      expect(callbackMocks.joinTeam).toHaveBeenCalledWith("team-1")
    })

    it("requests claiming a name", () => {
      fireEvent.click(screen.getByRole("button", { name: "Claim overview" }))
      expect(callbackMocks.claimName).toHaveBeenCalledWith("Sam")
    })
  })

  describe("when Level One has started without a local identity", () => {
    beforeEach(() => {
      useLobbyExperienceControllerMock.mockReturnValue(
        lobbyResult({
          snapshot: snapshot({ currentLevel: 1 }),
          identity: null,
        })
      )
      render(
        <LobbyExperience gameId={TEST_FIXTURES.gameId} initialPassword={null} />
      )
    })

    it("renders the started screen instead of Level One", () => {
      expect(screen.getByTestId("started")).toBeTruthy()
    })
  })

  describe("when an unknown level is active", () => {
    beforeEach(() => {
      useLobbyExperienceControllerMock.mockReturnValue(
        lobbyResult({
          snapshot: snapshot({
            currentLevel: 4 as GameReadResponse["game"]["currentLevel"],
          }),
        })
      )
      render(
        <LobbyExperience gameId={TEST_FIXTURES.gameId} initialPassword={null} />
      )
    })

    it("renders the started screen", () => {
      expect(screen.getByTestId("started")).toBeTruthy()
    })
  })

  describe("when Level Two has started without a local identity", () => {
    beforeEach(() => {
      useLobbyExperienceControllerMock.mockReturnValue(
        lobbyResult({
          snapshot: snapshot({ currentLevel: 2 }),
          identity: null,
        })
      )
      render(
        <LobbyExperience gameId={TEST_FIXTURES.gameId} initialPassword={null} />
      )
    })

    it("renders the started screen instead of Level Two", () => {
      expect(screen.getByTestId("started")).toBeTruthy()
    })
  })

  describe("when an unassigned player details screen is shown", () => {
    beforeEach(() => {
      useLobbyExperienceControllerMock.mockReturnValue(
        lobbyResult({
          selectedPlayer: {
            player: {
              playerId: TEST_FIXTURES.playerId,
              name: "Alex",
              teamId: null,
            },
            team: null,
          },
        })
      )
      render(
        <LobbyExperience gameId={TEST_FIXTURES.gameId} initialPassword={null} />
      )
      fireEvent.click(
        screen.getByRole("button", { name: "Confirm player leave team" })
      )
    })

    it("does not submit a leave-team action without a team", () => {
      expect(callbackMocks.leaveSelectedTeam).not.toHaveBeenCalled()
    })
  })

  describe("when ready overview mutations are open", () => {
    beforeEach(() => {
      const result = lobbyResult()
      result.teamState.createOpen = true
      result.gameState.waitingOpen = true
      result.gameState.confirmLeaveGame = true
      useLobbyExperienceControllerMock.mockReturnValue(result)
      render(
        <LobbyExperience gameId={TEST_FIXTURES.gameId} initialPassword={null} />
      )
    })

    it("renders the ready overview", () => {
      expect(screen.getByTestId("ready")).toBeTruthy()
    })
  })

  describe("when the ready overview is displayed", () => {
    beforeEach(() => {
      useLobbyExperienceControllerMock.mockReturnValue(lobbyResult())
      render(
        <LobbyExperience gameId={TEST_FIXTURES.gameId} initialPassword={null} />
      )
    })
    it("changes readiness", () => {
      fireEvent.click(screen.getByRole("button", { name: "Readiness" }))
      expect(callbackMocks.handleReadiness).toHaveBeenCalledOnce()
    })
  })

  it("renders the ready overview for the lobby state", () => {
    render(
      <LobbyExperience gameId={TEST_FIXTURES.gameId} initialPassword={null} />
    )
    expect(screen.getByTestId("ready")).toBeTruthy()
  })
})
