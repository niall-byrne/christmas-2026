import { act, cleanup, renderHook, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { PlayerRemovalVoteStatusResponse } from "@/contracts/game/api/data/player"
import { useLobbyStateRemovalVote } from "@/game/ui/state/hooks/lobby/useLobbyStateRemovalVote"

type HookResult<T> = { current: T }

describe("useLobbyStateRemovalVote", () => {
  const TEST_FIXTURES = {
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
  })
})
