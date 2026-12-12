import { act, cleanup, renderHook, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import {
  GAME_LOBBY_LEVEL,
  type GameReadResponse,
} from "@/contracts/game/api/data/game"
import { useLobbyStatePlayer } from "@/game/ui/state/hooks/lobby/useLobbyStatePlayer"
import { lobbyTeamColors } from "@/game/ui/strings/lobby"

type HookResult<T> = { current: T }

describe("useLobbyStatePlayer", () => {
  const TEST_FIXTURES = {
    gameId: "a1b2c3d4e5f6g7h8i9j0k1l2",
    createdAt: "2026-12-12T00:00:00.000Z",
    teamId: "team-1",
    playerId: "player-1",
  } as const

  function snapshot(playerIds: string[]): GameReadResponse {
    return {
      game: {
        gameId: TEST_FIXTURES.gameId,
        name: "Lobby",
        currentLevel: GAME_LOBBY_LEVEL,
        revision: 1,
        createdAt: TEST_FIXTURES.createdAt,
        recipients: [],
      },
      players: playerIds.map((playerId) => ({
        playerId,
        name: "Alex",
        teamId: TEST_FIXTURES.teamId,
      })),
      lobby: {
        readinessByPlayerId: Object.fromEntries(
          playerIds.map((playerId) => [playerId, false])
        ),
      },
      levels: {},
      teams: [
        {
          teamId: TEST_FIXTURES.teamId,
          name: "North",
          color: lobbyTeamColors[0].value,
          score: 0,
        },
      ],
    }
  }

  afterEach(() => {
    cleanup()
  })

  describe("when player detail is open", () => {
    let result: HookResult<ReturnType<typeof useLobbyStatePlayer>>

    beforeEach(() => {
      result = renderHook(() =>
        useLobbyStatePlayer(snapshot([TEST_FIXTURES.playerId]))
      ).result
      act(() => {
        result.current.setSelectedPlayerId(TEST_FIXTURES.playerId)
        result.current.setConfirmRemoval(true)
        result.current.setConfirmRetract(true)
      })
    })

    it("tracks the selected player and vote confirmations", () => {
      expect(result.current.selectedPlayerId).toBe(TEST_FIXTURES.playerId)
      expect(result.current.confirmRemoval).toBe(true)
      expect(result.current.confirmRetract).toBe(true)
    })
  })

  describe("when a selected player disappears from the snapshot", () => {
    let result: HookResult<ReturnType<typeof useLobbyStatePlayer>>

    beforeEach(async () => {
      const hook = renderHook(
        ({ currentSnapshot }: { currentSnapshot: GameReadResponse }) =>
          useLobbyStatePlayer(currentSnapshot),
        {
          initialProps: { currentSnapshot: snapshot([TEST_FIXTURES.playerId]) },
        }
      )
      result = hook.result
      act(() => result.current.setSelectedPlayerId(TEST_FIXTURES.playerId))
      hook.rerender({ currentSnapshot: snapshot([]) })
      await waitFor(() => {
        if (result.current.selectedPlayerId !== null)
          throw new Error("Missing player selection has not been cleared")
      })
    })

    it("closes player detail", () => {
      expect(result.current.selectedPlayerId).toBeNull()
    })
  })
})
