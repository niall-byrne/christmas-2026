import { act, cleanup, renderHook, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import {
  GAME_LOBBY_LEVEL,
  type GameReadResponse,
} from "@/contracts/game/api/data/game"
import { useLobbyStateTeam } from "@/game/ui/state/hooks/lobby/useLobbyStateTeam"
import { lobbyTeamColors } from "@/game/ui/strings/lobby"

type HookResult<T> = { current: T }

describe("useLobbyStateTeam", () => {
  const TEST_FIXTURES = {
    gameId: "a1b2c3d4e5f6g7h8i9j0k1l2",
    createdAt: "2026-12-12T00:00:00.000Z",
    teamId: "team-1",
    teamName: "North",
    changedTeamName: "New team",
    changedColor: lobbyTeamColors[1].value,
  } as const

  function snapshot(teamIds: string[]): GameReadResponse {
    return {
      game: {
        gameId: TEST_FIXTURES.gameId,
        name: "Lobby",
        currentLevel: GAME_LOBBY_LEVEL,
        revision: 1,
        createdAt: TEST_FIXTURES.createdAt,
        recipients: [],
      },
      teams: teamIds.map((teamId) => ({
        teamId,
        name: TEST_FIXTURES.teamName,
        color: lobbyTeamColors[0].value,
        score: 0,
      })),
      players: [],
      lobby: { readinessByPlayerId: {} },
      levels: {},
    }
  }

  afterEach(() => {
    cleanup()
  })

  describe("when the create-team dialog is opened", () => {
    let result: HookResult<ReturnType<typeof useLobbyStateTeam>>

    beforeEach(() => {
      result = renderHook(() => useLobbyStateTeam(snapshot([]))).result
      act(() => result.current.setCreateOpen(true))
    })

    it("tracks the team creation form visibility", () => {
      expect(result.current.createOpen).toBe(true)
    })
  })

  describe("when the create-team form is edited and reset", () => {
    let result: HookResult<ReturnType<typeof useLobbyStateTeam>>

    beforeEach(() => {
      result = renderHook(() => useLobbyStateTeam(snapshot([]))).result
      act(() => {
        result.current.setTeamName(TEST_FIXTURES.changedTeamName)
        result.current.setTeamColor(TEST_FIXTURES.changedColor)
      })
      act(() => result.current.resetTeamForm())
    })

    it("restores the default team name and preset color", () => {
      expect(result.current.teamName).toBe("")
      expect(result.current.teamColor).toBe(lobbyTeamColors[0].value)
    })
  })

  describe("when a selected team disappears from the snapshot", () => {
    let result: HookResult<ReturnType<typeof useLobbyStateTeam>>

    beforeEach(async () => {
      const hook = renderHook(
        ({ currentSnapshot }: { currentSnapshot: GameReadResponse }) =>
          useLobbyStateTeam(currentSnapshot),
        { initialProps: { currentSnapshot: snapshot([TEST_FIXTURES.teamId]) } }
      )
      result = hook.result
      act(() => result.current.setSelectedTeamId(TEST_FIXTURES.teamId))
      hook.rerender({ currentSnapshot: snapshot([]) })
      await waitFor(() => {
        if (result.current.selectedTeamId !== null)
          throw new Error("Missing team selection has not been cleared")
      })
    })

    it("returns navigation to the team overview", () => {
      expect(result.current.selectedTeamId).toBeNull()
    })
  })
})
