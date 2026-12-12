import { act, cleanup, renderHook, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { PlayerRemovalVoteStatusResponse } from "@/contracts/game/api/data/player"
import { useLobbyStateRemovalVote } from "@/game/ui/state/hooks/lobby/useLobbyStateRemovalVote"
import { gameSoundEvents } from "@/game/ui/sound/gameSoundEventGenerator"

type HookResult<T> = { current: T }

describe("useLobbyStateRemovalVote", () => {
  const TEST_FIXTURES = {
    gameId: "a1b2c3d4e5f6g7h8i9j0k1l2",
    targetPlayerId: "target-1",
    callerPlayerId: "caller-1",
    approvedStatus: {
      targetPlayerId: "target-1",
      pending: true,
      approved: true,
    } satisfies PlayerRemovalVoteStatusResponse,
    unapprovedStatus: {
      targetPlayerId: "target-1",
      pending: true,
      approved: false,
    } satisfies PlayerRemovalVoteStatusResponse,
  } as const

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  describe("when a different player is selected", () => {
    let fetchStatus: (
      targetPlayerId: string
    ) => Promise<PlayerRemovalVoteStatusResponse | null>
    let result: HookResult<ReturnType<typeof useLobbyStateRemovalVote>>

    beforeEach(async () => {
      fetchStatus = vi.fn(async (targetPlayerId: string) =>
        targetPlayerId === TEST_FIXTURES.targetPlayerId
          ? TEST_FIXTURES.approvedStatus
          : null
      )
      const hook = renderHook(() =>
        useLobbyStateRemovalVote({
          gameId: TEST_FIXTURES.gameId,
          targetPlayerId: TEST_FIXTURES.targetPlayerId,
          callerPlayerId: TEST_FIXTURES.callerPlayerId,
          fetchStatus,
          revision: 1,
        })
      )
      result = hook.result
      await waitFor(() =>
        expect(result.current.status).toEqual({
          pending: true,
          approved: true,
        })
      )
    })

    it("loads only the caller-specific approval status for the target", () => {
      expect(fetchStatus).toHaveBeenCalledWith(TEST_FIXTURES.targetPlayerId)
      expect(result.current.status).toEqual({
        pending: true,
        approved: true,
      })
    })
  })

  describe("when the caller selects themself", () => {
    let fetchStatus: (
      targetPlayerId: string
    ) => Promise<PlayerRemovalVoteStatusResponse | null>
    let result: HookResult<ReturnType<typeof useLobbyStateRemovalVote>>

    beforeEach(async () => {
      fetchStatus = vi.fn(async (targetPlayerId: string) =>
        targetPlayerId === TEST_FIXTURES.targetPlayerId
          ? TEST_FIXTURES.approvedStatus
          : null
      )
      const hook = renderHook(() =>
        useLobbyStateRemovalVote({
          gameId: TEST_FIXTURES.gameId,
          targetPlayerId: TEST_FIXTURES.callerPlayerId,
          callerPlayerId: TEST_FIXTURES.callerPlayerId,
          fetchStatus,
          revision: 1,
        })
      )
      result = hook.result
      await waitFor(() => {
        if (result.current.status !== null)
          throw new Error("Self-removal status has not settled")
      })
    })

    it("does not request a self-removal vote status", () => {
      expect(fetchStatus).not.toHaveBeenCalled()
      expect(result.current.status).toBeNull()
    })
  })

  describe("when approval status is refreshed after a vote action", () => {
    let result: HookResult<ReturnType<typeof useLobbyStateRemovalVote>>

    beforeEach(async () => {
      const fetchStatus = vi
        .fn()
        .mockResolvedValueOnce(TEST_FIXTURES.unapprovedStatus)
        .mockResolvedValueOnce(TEST_FIXTURES.approvedStatus)
      const hook = renderHook(() =>
        useLobbyStateRemovalVote({
          gameId: TEST_FIXTURES.gameId,
          targetPlayerId: TEST_FIXTURES.targetPlayerId,
          callerPlayerId: TEST_FIXTURES.callerPlayerId,
          fetchStatus,
          revision: 1,
        })
      )
      result = hook.result
      await waitFor(() => {
        if (result.current.status?.approved !== false)
          throw new Error("Initial removal status has not loaded")
      })
      await act(async () => {
        await result.current.refresh()
      })
    })

    it("updates the selected target to the caller's latest approval state", () => {
      expect(result.current.status).toEqual({
        pending: true,
        approved: true,
      })
    })

    describe("when loading approval status fails", () => {
      let result: HookResult<ReturnType<typeof useLobbyStateRemovalVote>>

      beforeEach(async () => {
        vi.spyOn(gameSoundEvents, "error")
        const fetchStatus = vi
          .fn()
          .mockRejectedValueOnce(new Error("Vote status is unavailable."))
          .mockResolvedValueOnce(TEST_FIXTURES.unapprovedStatus)
        const hook = renderHook(() =>
          useLobbyStateRemovalVote({
            gameId: TEST_FIXTURES.gameId,
            targetPlayerId: TEST_FIXTURES.targetPlayerId,
            callerPlayerId: TEST_FIXTURES.callerPlayerId,
            fetchStatus,
            revision: 1,
          })
        )
        result = hook.result
        await waitFor(() => {
          if (result.current.statusError !== "Vote status is unavailable.")
            throw new Error("Vote status failure has not loaded")
        })
        await act(async () => {
          await result.current.refresh()
        })
      })

      it("clears the error and loads status after retrying", () => {
        expect(result.current.statusError).toBeNull()
        expect(result.current.status).toEqual({
          pending: true,
          approved: false,
        })
      })

      it("emits an error sound event for the failed status request", () => {
        expect(gameSoundEvents.error).toHaveBeenCalledWith(TEST_FIXTURES.gameId)
      })
    })

    describe("when approval status is unavailable", () => {
      let result: HookResult<ReturnType<typeof useLobbyStateRemovalVote>>

      beforeEach(async () => {
        const fetchStatus = vi.fn(async () => null)
        const hook = renderHook(() =>
          useLobbyStateRemovalVote({
            gameId: TEST_FIXTURES.gameId,
            targetPlayerId: TEST_FIXTURES.targetPlayerId,
            callerPlayerId: TEST_FIXTURES.callerPlayerId,
            fetchStatus,
            revision: 1,
          })
        )
        result = hook.result
        await waitFor(() => {
          if (
            result.current.statusError !==
            "Could not load your removal-vote status. Try again."
          )
            throw new Error("Unavailable vote status has not loaded")
        })
      })

      it("does not mistake an unavailable status for no approval", () => {
        expect(result.current.status).toBeNull()
        expect(result.current.statusError).toBe(
          "Could not load your removal-vote status. Try again."
        )
      })
    })
  })
})
