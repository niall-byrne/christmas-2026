import { act, cleanup, renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { GameReadResponse } from "@/contracts/game/api/data/game"
import { useLobbyExperienceController } from "@/game/ui/state/hooks/lobby/useLobbyExperienceController"

const mocks = vi.hoisted(() => ({
  useLobbyController: vi.fn(),
  useLobbyStateAction: vi.fn(),
  useLobbyStateGame: vi.fn(),
  useLobbyStatePlayer: vi.fn(),
  useLobbyStateRemovalVote: vi.fn(),
  useLobbyStateTeam: vi.fn(),
}))

vi.mock("@/game/ui/state/hooks/lobby/useLobbyController", () => ({
  useLobbyController: mocks.useLobbyController,
}))
vi.mock("@/game/ui/state/hooks/lobby/useLobbyStateAction", () => ({
  useLobbyStateAction: mocks.useLobbyStateAction,
}))
vi.mock("@/game/ui/state/hooks/lobby/useLobbyStateGame", () => ({
  useLobbyStateGame: mocks.useLobbyStateGame,
}))
vi.mock("@/game/ui/state/hooks/lobby/useLobbyStatePlayer", () => ({
  useLobbyStatePlayer: mocks.useLobbyStatePlayer,
}))
vi.mock("@/game/ui/state/hooks/lobby/useLobbyStateRemovalVote", () => ({
  useLobbyStateRemovalVote: mocks.useLobbyStateRemovalVote,
}))
vi.mock("@/game/ui/state/hooks/lobby/useLobbyStateTeam", () => ({
  useLobbyStateTeam: mocks.useLobbyStateTeam,
}))

describe("useLobbyExperienceController", () => {
  const TEST_FIXTURES = {
    gameId: "a1b2c3d4e5f6g7h8i9j0k1l2",
    teamId: "z9y8x7w6v5u4t3s2r1q0p9o8",
    playerId: "m1n2b3v4c5x6z7l8k9j0h1g2",
  } as const

  let snapshot: GameReadResponse
  let controller: Record<string, unknown>
  let actionRun: ReturnType<typeof vi.fn>
  let refresh: ReturnType<typeof vi.fn>
  let setConfirmRemoval: ReturnType<typeof vi.fn>
  let setConfirmRetract: ReturnType<typeof vi.fn>
  let setCreateOpen: ReturnType<typeof vi.fn>
  let resetTeamForm: ReturnType<typeof vi.fn>
  let setWaitingOpen: ReturnType<typeof vi.fn>
  let setConfirmLeaveGame: ReturnType<typeof vi.fn>

  beforeEach(() => {
    snapshot = {
      game: {
        gameId: TEST_FIXTURES.gameId,
        name: "Lobby",
        currentLevel: 0,
        revision: 3,
        createdAt: "2026-12-12T00:00:00.000Z",
        recipients: ["Alex", "Sam"],
      },
      players: [
        {
          playerId: TEST_FIXTURES.playerId,
          name: "Alex",
          teamId: TEST_FIXTURES.teamId,
        },
        {
          playerId: "t1u2v3w4x5y6z7a8b9c0d1e2",
          name: "Sam",
          teamId: TEST_FIXTURES.teamId,
        },
      ],
      lobby: {
        readinessByPlayerId: {
          [TEST_FIXTURES.playerId]: true,
          t1u2v3w4x5y6z7a8b9c0d1e2: false,
        },
      },
      levels: {},
      teams: [
        {
          teamId: TEST_FIXTURES.teamId,
          name: "North",
          color: "#991b1b",
          score: 0,
        },
      ],
    }

    actionRun = vi.fn(async (operation: () => unknown) => operation())
    refresh = vi.fn(async () => undefined)
    setConfirmRemoval = vi.fn()
    setConfirmRetract = vi.fn()
    setCreateOpen = vi.fn()
    resetTeamForm = vi.fn()
    setWaitingOpen = vi.fn()
    setConfirmLeaveGame = vi.fn()

    controller = {
      snapshot,
      identity: {
        playerId: TEST_FIXTURES.playerId,
        name: "Alex",
        teamId: TEST_FIXTURES.teamId,
      },
      view: "ready",
      availableNames: ["Sam"],
      mutationError: null,
      passwordError: null,
      countdown: null,
      countdownAnnouncement: "",
      getVoteStatus: vi.fn(),
      approveRemoval: vi.fn(async () => ({})),
      retractRemoval: vi.fn(async () => ({})),
      joinRoom: vi.fn(async () => undefined),
      setReady: vi.fn(async () => ({})),
      createTeam: vi.fn(async () => ({})),
      leaveTeam: vi.fn(async () => ({})),
      leaveGame: vi.fn(async () => true),
      retry: vi.fn(async () => undefined),
    }

    mocks.useLobbyController.mockReturnValue(controller)
    mocks.useLobbyStateAction.mockReturnValue({
      inFlight: false,
      run: actionRun,
    })
    mocks.useLobbyStateGame.mockReturnValue({
      password: "rudolph",
      setPassword: vi.fn(),
      waitingOpen: false,
      setWaitingOpen,
      confirmLeaveGame: false,
      setConfirmLeaveGame,
    })
    mocks.useLobbyStateTeam.mockReturnValue({
      selectedTeamId: TEST_FIXTURES.teamId,
      setSelectedTeamId: vi.fn(),
      confirmLeaveTeam: false,
      setConfirmLeaveTeam: vi.fn(),
      createOpen: false,
      setCreateOpen,
      teamName: "North",
      teamColor: "#991b1b",
      setTeamName: vi.fn(),
      setTeamColor: vi.fn(),
      resetTeamForm,
    })
    mocks.useLobbyStatePlayer.mockReturnValue({
      selectedPlayerId: TEST_FIXTURES.playerId,
      setSelectedPlayerId: vi.fn(),
      confirmRemoval: false,
      setConfirmRemoval,
      confirmRetract: false,
      setConfirmRetract,
    })
    mocks.useLobbyStateRemovalVote.mockReturnValue({
      status: null,
      loading: false,
      statusError: null,
      refresh,
    })
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  describe("when lobby experience state is derived", () => {
    let hook: {
      result: { current: ReturnType<typeof useLobbyExperienceController> }
    }
    beforeEach(() => {
      hook = renderHook(() =>
        useLobbyExperienceController(TEST_FIXTURES.gameId, null)
      )
    })

    it("derives the selected team", () =>
      expect(hook.result.current.selectedTeam?.teamId).toBe(
        TEST_FIXTURES.teamId
      ))
    it("derives the selected player", () =>
      expect(hook.result.current.selectedPlayer?.player.playerId).toBe(
        TEST_FIXTURES.playerId
      ))
    it("derives the local team", () =>
      expect(hook.result.current.localTeam?.teamId).toBe(TEST_FIXTURES.teamId))
    it("derives the local readiness state", () =>
      expect(hook.result.current.localPlayer?.ready).toBe(true))
  })

  describe("when the room password is submitted", () => {
    beforeEach(async () => {
      const hook = renderHook(() =>
        useLobbyExperienceController(TEST_FIXTURES.gameId, null)
      )
      await act(async () => {
        hook.result.current.submitPassword({ preventDefault: vi.fn() } as never)
      })
    })

    it("runs the room join action", () =>
      expect(controller.joinRoom).toHaveBeenCalledWith("rudolph"))
  })

  describe("when a removal vote is approved", () => {
    beforeEach(async () => {
      const hook = renderHook(() =>
        useLobbyExperienceController(TEST_FIXTURES.gameId, null)
      )
      await act(async () => {
        await hook.result.current.approveSelectedRemoval(TEST_FIXTURES.playerId)
      })
    })

    it("closes the removal confirmation", () =>
      expect(setConfirmRemoval).toHaveBeenCalledWith(false))
    it("refreshes removal status", () => expect(refresh).toHaveBeenCalled())
  })

  describe("when a removal vote is retracted", () => {
    beforeEach(async () => {
      const hook = renderHook(() =>
        useLobbyExperienceController(TEST_FIXTURES.gameId, null)
      )
      await act(async () => {
        await hook.result.current.retractSelectedRemoval(TEST_FIXTURES.playerId)
      })
    })

    it("closes the retraction confirmation", () =>
      expect(setConfirmRetract).toHaveBeenCalledWith(false))
    it("refreshes removal status", () => expect(refresh).toHaveBeenCalled())
  })

  describe("when team creation is submitted", () => {
    beforeEach(async () => {
      const hook = renderHook(() =>
        useLobbyExperienceController(TEST_FIXTURES.gameId, null)
      )
      await act(async () => {
        hook.result.current.submitCreateTeam({
          preventDefault: vi.fn(),
        } as never)
      })
    })

    it("creates a trimmed team", () => {
      expect(controller.createTeam).toHaveBeenCalledWith("North", "#991b1b")
    })
  })

  describe("after team creation succeeds", () => {
    beforeEach(async () => {
      const hook = renderHook(() =>
        useLobbyExperienceController(TEST_FIXTURES.gameId, null)
      )
      await act(async () => {
        hook.result.current.submitCreateTeam({
          preventDefault: vi.fn(),
        } as never)
      })
    })

    it("closes team creation", () => {
      expect(setCreateOpen).toHaveBeenCalledWith(false)
    })
  })

  describe("after the team form is submitted", () => {
    beforeEach(async () => {
      const hook = renderHook(() =>
        useLobbyExperienceController(TEST_FIXTURES.gameId, null)
      )
      await act(async () => {
        hook.result.current.submitCreateTeam({
          preventDefault: vi.fn(),
        } as never)
      })
    })

    it("resets the team form", () => {
      expect(resetTeamForm).toHaveBeenCalled()
    })
  })

  describe("when local readiness is already true", () => {
    beforeEach(() => {
      const hook = renderHook(() =>
        useLobbyExperienceController(TEST_FIXTURES.gameId, null)
      )
      hook.result.current.handleReadiness()
    })

    it("opens the waiting state", () =>
      expect(setWaitingOpen).toHaveBeenCalledWith(true))
  })

  describe("when leave-game succeeds", () => {
    beforeEach(async () => {
      const hook = renderHook(() =>
        useLobbyExperienceController(TEST_FIXTURES.gameId, null)
      )
      await act(async () => {
        await hook.result.current.leaveGame()
      })
    })

    it("closes leave-game confirmation", () =>
      expect(setConfirmLeaveGame).toHaveBeenCalledWith(false))
  })

  describe("when readiness is cleared", () => {
    beforeEach(async () => {
      const hook = renderHook(() =>
        useLobbyExperienceController(TEST_FIXTURES.gameId, null)
      )
      await act(async () => {
        await hook.result.current.clearReadiness()
      })
    })

    it("clears server readiness", () =>
      expect(controller.setReady).toHaveBeenCalledWith(false))
    it("closes waiting state", () =>
      expect(setWaitingOpen).toHaveBeenCalledWith(false))
  })
})
