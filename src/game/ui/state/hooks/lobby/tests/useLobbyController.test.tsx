import { act, cleanup, renderHook, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
  GAME_LOBBY_LEVEL,
  type GameReadResponse,
} from "@/contracts/game/api/data/game"
import type { PlayerRemovalVoteStatusResponse } from "@/contracts/game/api/data/player"
import {
  hasLobbyConsensus,
  useLobbyController,
} from "@/game/ui/state/hooks/lobby/useLobbyController"
import { gameClientState } from "@/game/ui/state/clientState"
import { lobbyTeamColors } from "@/game/ui/strings/lobby"
import { gameSoundEvents } from "@/game/ui/sound/gameSoundEventGenerator"

const useGameStateMock = vi.hoisted(() => vi.fn())
vi.mock("@/game/ui/state/hooks/useGameState", () => ({
  useGameState: useGameStateMock,
}))

type HookResult = {
  result: { current: ReturnType<typeof useLobbyController> }
  rerender: () => void
}

describe("useLobbyController", () => {
  const TEST_FIXTURES = {
    gameId: "a1b2c3d4e5f6g7h8i9j0k1l2",
    createdAt: "2026-12-12T00:00:00.000Z",
    playerId: "m1n2b3v4c5x6z7l8k9j0h1g2",
    playerName: "Alex",
    teamId: "z9y8x7w6v5u4t3s2r1q0p9o8",
    teamName: "North",
    nameToClaim: "Sam",
    errorMessage: "Team is full.",
    voteTargetId: "a9b8c7d6e5f4g3h2i1j0k9l8",
    secondPlayerId: "t1u2v3w4x5y6z7a8b9c0d1e2",
  } as const

  function snapshot(options?: {
    includeLocalPlayer?: boolean
    includeUnassignedPlayer?: boolean
    revision?: number
    ready?: boolean
  }): GameReadResponse {
    const players: GameReadResponse["players"] = options?.includeLocalPlayer
      ? [
          {
            playerId: TEST_FIXTURES.playerId,
            name: TEST_FIXTURES.playerName,
            teamId: TEST_FIXTURES.teamId,
          },
        ]
      : []
    if (options?.includeUnassignedPlayer) {
      players.push({
        playerId: TEST_FIXTURES.playerId,
        name: TEST_FIXTURES.nameToClaim,
        teamId: null,
      })
    }
    return {
      game: {
        gameId: TEST_FIXTURES.gameId,
        name: "Lobby",
        currentLevel: GAME_LOBBY_LEVEL,
        revision: options?.revision ?? 3,
        createdAt: TEST_FIXTURES.createdAt,
        recipients: ["Alex", "Sam"],
      },
      players,
      lobby: {
        readinessByPlayerId: Object.fromEntries(
          players.map((player) => [
            player.playerId,
            player.playerId === TEST_FIXTURES.playerId
              ? (options?.ready ?? false)
              : false,
          ])
        ),
      },
      levels: {},
      teams: [
        {
          teamId: TEST_FIXTURES.teamId,
          name: TEST_FIXTURES.teamName,
          color: lobbyTeamColors[0].value,
          score: 0,
        },
      ],
    }
  }

  function consensusSnapshot(options?: {
    revision?: number
    ready?: boolean
    unassigned?: boolean
  }): GameReadResponse {
    const base = snapshot({ includeLocalPlayer: true, ready: true })
    return {
      ...base,
      game: {
        gameId: base.game.gameId,
        name: base.game.name,
        revision: options?.revision ?? base.game.revision,
        createdAt: base.game.createdAt,
        recipients: base.game.recipients,
        currentLevel: GAME_LOBBY_LEVEL,
      },
      players: [
        ...base.players,
        {
          playerId: TEST_FIXTURES.secondPlayerId,
          name: "Jordan",
          teamId: options?.unassigned ? null : TEST_FIXTURES.teamId,
        },
      ],
      lobby: {
        readinessByPlayerId: {
          ...base.lobby.readinessByPlayerId,
          [TEST_FIXTURES.playerId]: options?.ready ?? true,
          [TEST_FIXTURES.secondPlayerId]: !options?.unassigned,
        },
      },
    }
  }

  function identityResponse(
    teamId: string | null = TEST_FIXTURES.teamId
  ): Response {
    return Response.json({
      playerId: TEST_FIXTURES.playerId,
      name: TEST_FIXTURES.playerName,
      teamId,
    })
  }

  function configureAuthorizedSnapshot(
    currentSnapshot = snapshot(),
    identity: Response = new Response(null, { status: 401 })
  ) {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input)
        if (url.endsWith("/players/me")) return identity.clone()
        return Response.json(currentSnapshot)
      })
    )
  }

  afterEach(() => {
    cleanup()
    gameClientState.clearSnapshot(TEST_FIXTURES.gameId)
    localStorage.clear()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  describe("when room snapshot access is unauthorized", () => {
    let hook: HookResult

    beforeEach(async () => {
      useGameStateMock.mockReturnValue(null)
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => new Response(null, { status: 401 }))
      )
      hook = renderHook(() =>
        useLobbyController(TEST_FIXTURES.gameId, null)
      ) as HookResult
      await waitFor(() => {
        if (hook.result.current.view !== "password")
          throw new Error("Room password state has not loaded")
      })
    })

    it("shows the room password state without subscribing before authorization", () => {
      expect(hook.result.current.view).toBe("password")
      expect(useGameStateMock).toHaveBeenLastCalledWith(
        TEST_FIXTURES.gameId,
        false
      )
    })
  })

  describe("when the game snapshot is unavailable", () => {
    let hook: HookResult

    beforeEach(async () => {
      useGameStateMock.mockReturnValue(null)
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => new Response(null, { status: 404 }))
      )
      hook = renderHook(() =>
        useLobbyController(TEST_FIXTURES.gameId, null)
      ) as HookResult
      await waitFor(() => {
        if (hook.result.current.view !== "unavailable")
          throw new Error("Unavailable game state has not loaded")
      })
    })

    it("shows the unavailable-game state", () => {
      expect(hook.result.current.view).toBe("unavailable")
    })
  })

  describe("when the game snapshot request fails", () => {
    let hook: HookResult

    beforeEach(async () => {
      useGameStateMock.mockReturnValue(null)
      vi.spyOn(gameSoundEvents, "error")
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => new Response(null, { status: 503 }))
      )
      hook = renderHook(() =>
        useLobbyController(TEST_FIXTURES.gameId, null)
      ) as HookResult
      await waitFor(() => {
        if (hook.result.current.view !== "sync-error")
          throw new Error("Snapshot synchronization error has not loaded")
      })
    })

    it("emits an error sound event for the visible synchronization error", () => {
      expect(gameSoundEvents.error).toHaveBeenCalledWith(TEST_FIXTURES.gameId)
    })
  })

  describe("when the room snapshot loads and identity is unauthorized", () => {
    let hook: HookResult

    beforeEach(async () => {
      useGameStateMock.mockReturnValue(null)
      configureAuthorizedSnapshot()
      hook = renderHook(() =>
        useLobbyController(TEST_FIXTURES.gameId, null)
      ) as HookResult
      await waitFor(() => {
        if (hook.result.current.view !== "claim")
          throw new Error("Name claim state has not loaded")
      })
    })

    it("offers only names not already claimed in the game", () => {
      expect(hook.result.current.availableNames).toEqual(["Alex", "Sam"])
    })
  })

  describe("when the authenticated player is present in the snapshot", () => {
    let hook: HookResult

    beforeEach(async () => {
      useGameStateMock.mockReturnValue(null)
      configureAuthorizedSnapshot(
        snapshot({ includeLocalPlayer: true }),
        identityResponse()
      )
      hook = renderHook(() =>
        useLobbyController(TEST_FIXTURES.gameId, null)
      ) as HookResult
      await waitFor(() => {
        if (hook.result.current.view !== "ready")
          throw new Error("Ready state has not loaded")
      })
    })

    it("restores the authenticated identity as lobby metadata", () => {
      expect(hook.result.current.identity).toEqual({
        playerId: TEST_FIXTURES.playerId,
        name: TEST_FIXTURES.playerName,
        teamId: TEST_FIXTURES.teamId,
      })
      expect(
        localStorage.getItem(`lobby.identity.${TEST_FIXTURES.gameId}`)
      ).toBe(
        JSON.stringify({
          playerId: TEST_FIXTURES.playerId,
          name: TEST_FIXTURES.playerName,
          teamId: TEST_FIXTURES.teamId,
        })
      )
    })
  })

  describe("when the authenticated player is absent from the snapshot", () => {
    let hook: HookResult

    beforeEach(async () => {
      useGameStateMock.mockReturnValue(null)
      localStorage.setItem(
        `lobby.identity.${TEST_FIXTURES.gameId}`,
        JSON.stringify({
          playerId: TEST_FIXTURES.playerId,
          name: TEST_FIXTURES.playerName,
          teamId: TEST_FIXTURES.teamId,
        })
      )
      configureAuthorizedSnapshot(snapshot(), identityResponse())
      hook = renderHook(() =>
        useLobbyController(TEST_FIXTURES.gameId, null)
      ) as HookResult
      await waitFor(() => {
        if (hook.result.current.view !== "claim")
          throw new Error("Name claim state has not loaded")
      })
    })

    it("clears stale browser identity metadata", () => {
      expect(hook.result.current.identity).toBeNull()
      expect(
        localStorage.getItem(`lobby.identity.${TEST_FIXTURES.gameId}`)
      ).toBeNull()
    })
  })

  describe("when a claim-name request succeeds", () => {
    let hook: HookResult
    let claimResult: boolean

    beforeEach(async () => {
      useGameStateMock.mockReturnValue(null)
      configureAuthorizedSnapshot()
      const request = vi.mocked(fetch)
      let claimed = false
      request.mockImplementation(
        async (input: RequestInfo | URL, init?: RequestInit) => {
          const url = String(input)
          if (url.endsWith("/players/me"))
            return new Response(null, { status: 401 })
          if (url.endsWith("/players") && init?.method === "POST") {
            claimed = true
            return Response.json({
              playerId: TEST_FIXTURES.playerId,
              name: TEST_FIXTURES.nameToClaim,
              teamId: null,
            })
          }
          return Response.json(
            snapshot({
              includeUnassignedPlayer: claimed,
              revision: claimed ? 4 : 3,
            })
          )
        }
      )
      hook = renderHook(() =>
        useLobbyController(TEST_FIXTURES.gameId, null)
      ) as HookResult
      await waitFor(() => {
        if (hook.result.current.view !== "claim")
          throw new Error("Name claim state has not loaded")
      })
      await act(async () => {
        claimResult = await hook.result.current.claimName(
          TEST_FIXTURES.nameToClaim
        )
      })
    })

    it("claims the configured name and stores the returned identity", () => {
      expect(claimResult).toBe(true)
      expect(hook.result.current.identity).toEqual({
        playerId: TEST_FIXTURES.playerId,
        name: TEST_FIXTURES.nameToClaim,
        teamId: null,
      })
      expect(hook.result.current.view).toBe("ready")
    })
  })

  describe("when a team mutation fails", () => {
    let hook: HookResult
    let mutationResult: unknown

    beforeEach(async () => {
      useGameStateMock.mockReturnValue(null)
      configureAuthorizedSnapshot()
      vi.spyOn(gameSoundEvents, "error")
      const request = vi.mocked(fetch)
      request.mockImplementation(
        async (input: RequestInfo | URL, init?: RequestInit) => {
          const url = String(input)
          if (url.endsWith("/players/me"))
            return new Response(null, { status: 401 })
          if (
            url.endsWith(`/teams/${TEST_FIXTURES.teamId}/players`) &&
            init?.method === "POST"
          ) {
            return Response.json(
              { message: TEST_FIXTURES.errorMessage, error: "TEAM_FULL" },
              { status: 409 }
            )
          }
          return Response.json(snapshot())
        }
      )
      hook = renderHook(() =>
        useLobbyController(TEST_FIXTURES.gameId, null)
      ) as HookResult
      await waitFor(() => {
        if (hook.result.current.view !== "claim")
          throw new Error("Name claim state has not loaded")
      })
      await act(async () => {
        mutationResult = await hook.result.current.joinTeam(
          TEST_FIXTURES.teamId
        )
      })
    })

    it("keeps the mutation error available to the nearby control", () => {
      expect(mutationResult).toBeNull()
      expect(hook.result.current.mutationError).toBe(TEST_FIXTURES.errorMessage)
      expect(gameSoundEvents.error).toHaveBeenCalledWith(TEST_FIXTURES.gameId)
    })
  })

  describe("when a team is created", () => {
    let hook: HookResult
    let result: unknown

    beforeEach(async () => {
      useGameStateMock.mockReturnValue(null)
      configureAuthorizedSnapshot()
      vi.mocked(fetch).mockImplementation(
        async (input: RequestInfo | URL, init?: RequestInit) => {
          const url = String(input)
          if (url.endsWith("/players/me"))
            return new Response(null, { status: 401 })
          if (url.endsWith("/teams") && init?.method === "POST") {
            return Response.json({
              teamId: TEST_FIXTURES.teamId,
              name: "North",
              color: "#991b1b",
            })
          }
          if (
            url.endsWith("/players/ready") &&
            (init?.method === "POST" || init?.method === "DELETE")
          ) {
            return Response.json({ ready: init.method === "POST" })
          }
          if (
            url.endsWith(`/teams/${TEST_FIXTURES.teamId}/players`) &&
            init?.method === "DELETE"
          ) {
            return Response.json({ teamId: TEST_FIXTURES.teamId })
          }
          if (url.endsWith("/players") && init?.method === "DELETE") {
            return Response.json({ removed: true })
          }
          return Response.json(snapshot())
        }
      )
      hook = renderHook(() =>
        useLobbyController(TEST_FIXTURES.gameId, null)
      ) as HookResult
      await waitFor(() => {
        if (hook.result.current.view !== "claim")
          throw new Error("Claim state has not loaded")
      })
      await act(async () => {
        result = await hook.result.current.createTeam("North", "#991b1b")
      })
    })

    it("creates a team", () => {
      expect(result).toMatchObject({ teamId: TEST_FIXTURES.teamId })
      expect(hook.result.current.mutationError).toBeNull()
    })
  })

  describe("when readiness is set", () => {
    let hook: HookResult
    let result: unknown

    beforeEach(async () => {
      useGameStateMock.mockReturnValue(null)
      configureAuthorizedSnapshot()
      vi.mocked(fetch).mockImplementation(
        async (input: RequestInfo | URL, init?: RequestInit) => {
          const url = String(input)
          if (url.endsWith("/players/me"))
            return new Response(null, { status: 401 })
          if (url.endsWith("/players/ready") && init?.method === "POST")
            return Response.json({ ready: true })
          return Response.json(snapshot())
        }
      )
      hook = renderHook(() =>
        useLobbyController(TEST_FIXTURES.gameId, null)
      ) as HookResult
      await waitFor(() => {
        if (hook.result.current.view !== "claim")
          throw new Error("Claim state has not loaded")
      })
      await act(async () => {
        result = await hook.result.current.setReady(true)
      })
    })

    it("sets readiness", () => expect(result).toMatchObject({ ready: true }))
  })

  describe("when readiness is cleared", () => {
    let hook: HookResult
    let result: unknown

    beforeEach(async () => {
      useGameStateMock.mockReturnValue(null)
      configureAuthorizedSnapshot()
      vi.mocked(fetch).mockImplementation(
        async (input: RequestInfo | URL, init?: RequestInit) => {
          const url = String(input)
          if (url.endsWith("/players/me"))
            return new Response(null, { status: 401 })
          if (url.endsWith("/players/ready") && init?.method === "DELETE")
            return Response.json({ ready: false })
          return Response.json(snapshot())
        }
      )
      hook = renderHook(() =>
        useLobbyController(TEST_FIXTURES.gameId, null)
      ) as HookResult
      await waitFor(() => {
        if (hook.result.current.view !== "claim")
          throw new Error("Claim state has not loaded")
      })
      await act(async () => {
        result = await hook.result.current.setReady(false)
      })
    })

    it("clears readiness", () => expect(result).toMatchObject({ ready: false }))
  })

  describe("when the player leaves a team", () => {
    let hook: HookResult
    let result: unknown

    beforeEach(async () => {
      useGameStateMock.mockReturnValue(null)
      configureAuthorizedSnapshot()
      vi.mocked(fetch).mockImplementation(
        async (input: RequestInfo | URL, init?: RequestInit) => {
          const url = String(input)
          if (url.endsWith("/players/me"))
            return new Response(null, { status: 401 })
          if (
            url.endsWith(`/teams/${TEST_FIXTURES.teamId}/players`) &&
            init?.method === "DELETE"
          )
            return Response.json({ teamId: TEST_FIXTURES.teamId })
          return Response.json(snapshot())
        }
      )
      hook = renderHook(() =>
        useLobbyController(TEST_FIXTURES.gameId, null)
      ) as HookResult
      await waitFor(() => {
        if (hook.result.current.view !== "claim")
          throw new Error("Claim state has not loaded")
      })
      await act(async () => {
        result = await hook.result.current.leaveTeam(TEST_FIXTURES.teamId)
      })
    })

    it("leaves the team", () =>
      expect(result).toMatchObject({ teamId: TEST_FIXTURES.teamId }))
  })

  describe("when the player leaves the game", () => {
    let hook: HookResult
    let result: unknown

    beforeEach(async () => {
      useGameStateMock.mockReturnValue(null)
      configureAuthorizedSnapshot()
      vi.mocked(fetch).mockImplementation(
        async (input: RequestInfo | URL, init?: RequestInit) => {
          const url = String(input)
          if (url.endsWith("/players/me"))
            return new Response(null, { status: 401 })
          if (url.endsWith("/players") && init?.method === "DELETE")
            return Response.json({ removed: true })
          return Response.json(snapshot())
        }
      )
      hook = renderHook(() =>
        useLobbyController(TEST_FIXTURES.gameId, null)
      ) as HookResult
      await waitFor(() => {
        if (hook.result.current.view !== "claim")
          throw new Error("Claim state has not loaded")
      })
      await act(async () => {
        result = await hook.result.current.leaveGame()
      })
    })

    it("leaves the game", () => expect(result).toBe(true))
  })

  describe("when a lobby mutation throws a network error", () => {
    let hook: HookResult
    let result: unknown

    beforeEach(async () => {
      useGameStateMock.mockReturnValue(null)
      vi.spyOn(gameSoundEvents, "error")
      vi.stubGlobal(
        "fetch",
        vi.fn(async (input: RequestInfo | URL) => {
          const url = String(input)
          if (url.endsWith("/players/me"))
            return new Response(null, { status: 401 })
          if (url.endsWith(`/api/v1/games/${TEST_FIXTURES.gameId}`))
            return Response.json(snapshot())
          throw new Error("Network unavailable")
        })
      )
      hook = renderHook(() =>
        useLobbyController(TEST_FIXTURES.gameId, null)
      ) as HookResult
      await waitFor(() => {
        if (hook.result.current.view !== "claim")
          throw new Error("Claim state has not loaded")
      })
      await act(async () => {
        result = await hook.result.current.joinTeam(TEST_FIXTURES.teamId)
      })
    })

    it("reports the mutation failure", () => expect(result).toBeNull())
    it("shows the exception message", () => {
      expect(hook.result.current.mutationError).toBe("Network unavailable")
    })
  })

  describe("when room password submission fails", () => {
    let hook: HookResult

    beforeEach(async () => {
      useGameStateMock.mockReturnValue(null)
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => new Response(null, { status: 401 }))
      )
      hook = renderHook(() =>
        useLobbyController(TEST_FIXTURES.gameId, null)
      ) as HookResult
      await waitFor(() => {
        if (hook.result.current.view !== "password")
          throw new Error("Password state has not loaded")
      })
      await act(async () => {
        await hook.result.current.joinRoom("wrong-password")
      })
    })

    it("shows the incorrect-password state", () => {
      expect(hook.result.current.passwordError).toBe(
        "The room password is incorrect."
      )
    })
    it("ends the joining state", () =>
      expect(hook.result.current.joining).toBe(false))
  })

  describe("when a removal vote is approved", () => {
    let hook: HookResult
    let result: unknown

    beforeEach(async () => {
      useGameStateMock.mockReturnValue(null)
      vi.stubGlobal(
        "fetch",
        vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
          const url = String(input)
          if (url.endsWith("/players/me"))
            return new Response(null, { status: 401 })
          if (
            url.includes(
              `/players/${TEST_FIXTURES.voteTargetId}/remove-vote`
            ) &&
            init?.method === "POST"
          )
            return Response.json({ approved: true })
          return Response.json(snapshot())
        })
      )
      hook = renderHook(() =>
        useLobbyController(TEST_FIXTURES.gameId, null)
      ) as HookResult
      await waitFor(() => {
        if (hook.result.current.view !== "claim")
          throw new Error("Claim state has not loaded")
      })
      await act(async () => {
        result = await hook.result.current.approveRemoval(
          TEST_FIXTURES.voteTargetId
        )
      })
    })

    it("submits the removal approval", () => {
      expect(result).toEqual({ approved: true })
    })
  })

  describe("when a removal vote is retracted", () => {
    let hook: HookResult
    let result: unknown

    beforeEach(async () => {
      useGameStateMock.mockReturnValue(null)
      vi.stubGlobal(
        "fetch",
        vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
          const url = String(input)
          if (url.endsWith("/players/me"))
            return new Response(null, { status: 401 })
          if (
            url.includes(
              `/players/${TEST_FIXTURES.voteTargetId}/remove-vote`
            ) &&
            init?.method === "DELETE"
          )
            return Response.json({ retracted: true })
          return Response.json(snapshot())
        })
      )
      hook = renderHook(() =>
        useLobbyController(TEST_FIXTURES.gameId, null)
      ) as HookResult
      await waitFor(() => {
        if (hook.result.current.view !== "claim")
          throw new Error("Claim state has not loaded")
      })
      await act(async () => {
        result = await hook.result.current.retractRemoval(
          TEST_FIXTURES.voteTargetId
        )
      })
    })

    it("submits the removal retraction", () => {
      expect(result).toEqual({ retracted: true })
    })
  })

  describe("when removal status is requested for one target", () => {
    let hook: HookResult
    let status: PlayerRemovalVoteStatusResponse | null

    beforeEach(async () => {
      useGameStateMock.mockReturnValue(null)
      configureAuthorizedSnapshot()
      const request = vi.mocked(fetch)
      request.mockImplementation(async (input: RequestInfo | URL) => {
        const url = String(input)
        if (url.endsWith("/players/me"))
          return new Response(null, { status: 401 })
        if (
          url.includes(`/players/${TEST_FIXTURES.voteTargetId}/remove-vote`)
        ) {
          return Response.json({
            targetPlayerId: TEST_FIXTURES.voteTargetId,
            pending: true,
            approved: false,
          })
        }
        return Response.json(snapshot())
      })
      hook = renderHook(() =>
        useLobbyController(TEST_FIXTURES.gameId, null)
      ) as HookResult
      await waitFor(() => {
        if (hook.result.current.view !== "claim")
          throw new Error("Name claim state has not loaded")
      })
      await act(async () => {
        status = await hook.result.current.getVoteStatus(
          TEST_FIXTURES.voteTargetId
        )
      })
    })

    it("returns only pending and caller-specific approval status", () => {
      expect(status).toEqual({
        targetPlayerId: TEST_FIXTURES.voteTargetId,
        pending: true,
        approved: false,
      })
    })
  })

  describe("when checking lobby consensus", () => {
    it("requires complete teams, no unassigned players, all players ready, and lobby level", () => {
      const complete = consensusSnapshot()
      const player = complete.players[0]
      if (!player) throw new Error("Consensus fixture player is missing")
      const incomplete = {
        ...complete,
        players: [player],
      }
      const inProgress = {
        ...complete,
        game: { ...complete.game, currentLevel: 1 as const },
      }

      expect(hasLobbyConsensus(complete)).toBe(true)
      expect(hasLobbyConsensus(incomplete)).toBe(false)
      expect(hasLobbyConsensus(consensusSnapshot({ unassigned: true }))).toBe(
        false
      )
      expect(hasLobbyConsensus(consensusSnapshot({ ready: false }))).toBe(false)
      expect(hasLobbyConsensus({ ...complete, teams: [] })).toBe(false)
      expect(hasLobbyConsensus(inProgress)).toBe(false)
    })
  })

  describe("when the lobby reaches consensus", () => {
    let hook: HookResult

    beforeEach(async () => {
      useGameStateMock.mockReturnValue(null)
      configureAuthorizedSnapshot(consensusSnapshot(), identityResponse())
      vi.spyOn(gameSoundEvents, "countdownTick")
      hook = renderHook(() =>
        useLobbyController(TEST_FIXTURES.gameId, null)
      ) as HookResult
      await waitFor(() => {
        if (hook.result.current.countdown !== 15)
          throw new Error("Lobby countdown has not started")
      })
    })

    it("starts a 15-second countdown with a non-excessive announcement cadence", async () => {
      expect(hook.result.current.countdown).toBe(15)

      await waitFor(
        () => {
          if (hook.result.current.countdown !== 10)
            throw new Error("Countdown has not reached ten seconds")
        },
        { timeout: 7_000 }
      )

      expect(hook.result.current.countdown).toBe(10)
      expect(hook.result.current.countdownAnnouncement).toBe(
        "Game starts in 10 seconds."
      )
      expect(gameSoundEvents.countdownTick).toHaveBeenCalledWith(
        TEST_FIXTURES.gameId,
        10
      )
    }, 8_000)
  })

  describe("when consensus breaks during the countdown", () => {
    let hook: HookResult

    beforeEach(async () => {
      useGameStateMock.mockReturnValue(null)
      configureAuthorizedSnapshot(consensusSnapshot(), identityResponse())
      hook = renderHook(() =>
        useLobbyController(TEST_FIXTURES.gameId, null)
      ) as HookResult
      await waitFor(() => {
        if (hook.result.current.countdown !== 15)
          throw new Error("Lobby countdown has not started")
      })
      useGameStateMock.mockReturnValue(
        consensusSnapshot({ revision: 4, ready: false })
      )
      await act(async () => {
        hook.rerender()
      })
      await waitFor(() => {
        if (hook.result.current.countdown !== null)
          throw new Error("Lobby countdown has not been cancelled")
      })
    })

    it("cancels the countdown when an authoritative snapshot breaks consensus", () => {
      expect(hook.result.current.consensus).toBe(false)
      expect(hook.result.current.countdown).toBeNull()
    })
  })
})
