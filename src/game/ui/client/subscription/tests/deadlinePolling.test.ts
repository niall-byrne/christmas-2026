import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { GameReadResponse } from "@/contracts/game/api/data/game"
import { DeadlinePolling } from "@/game/ui/client/subscription/deadlinePolling"
import { gameClientLogger } from "@/game/ui/client/logger"

describe("DeadlinePolling", () => {
  const TEST_FIXTURES = {
    gameId: "a1b2c3d4e5f6g7h8i9j0k1l2",
    now: "2026-12-12T12:00:00.000Z",
    deadline: "2026-12-12T12:00:05.000Z",
  } as const

  function snapshot(
    deadline: string = TEST_FIXTURES.deadline
  ): GameReadResponse {
    return {
      game: {
        gameId: TEST_FIXTURES.gameId,
        name: "Game",
        currentLevel: 1,
        revision: 1,
        createdAt: TEST_FIXTURES.now,
        recipients: [],
      },
      teams: [],
      players: [],
      lobby: { readinessByPlayerId: {} },
      levels: {
        1: {
          roundStatus: "level_in_progress",
          roundStartedAt: TEST_FIXTURES.now,
          roundEndsAt: deadline,
          players: {},
          readinessByPlayerId: {},
          passedLyricsByTeamId: {},
          passedAnyByTeamId: {},
          completedAt: null,
          completionBonusAwardedByTeamId: {},
        },
      },
    }
  }

  let fetchSnapshot: ReturnType<typeof vi.fn<() => Promise<void>>>
  let polling: DeadlinePolling

  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(TEST_FIXTURES.now))
    fetchSnapshot = vi.fn(async () => {})
    polling = new DeadlinePolling({
      gameId: TEST_FIXTURES.gameId,
      fetchSnapshot,
    })
  })

  afterEach(() => {
    polling.stop()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  describe("when a round is in progress", () => {
    beforeEach(() => {
      polling.update(snapshot())
    })

    it("fetches at the deadline, not before", async () => {
      await vi.advanceTimersByTimeAsync(4_999)
      expect(fetchSnapshot).not.toHaveBeenCalled()

      await vi.advanceTimersByTimeAsync(1)
      expect(fetchSnapshot).toHaveBeenCalledOnce()
    })

    describe("after the deadline is reached", () => {
      beforeEach(async () => {
        await vi.advanceTimersByTimeAsync(5_000)
      })

      it("retries at exponentially increasing intervals capped at ten seconds", async () => {
        for (const delay of [1_000, 2_000, 4_000, 8_000, 10_000, 10_000]) {
          const previousCalls = fetchSnapshot.mock.calls.length
          await vi.advanceTimersByTimeAsync(delay - 1)
          expect(fetchSnapshot).toHaveBeenCalledTimes(previousCalls)
          await vi.advanceTimersByTimeAsync(1)
          expect(fetchSnapshot).toHaveBeenCalledTimes(previousCalls + 1)
        }
      })
    })

    it("does not reset the retry schedule for a new revision with the same deadline", async () => {
      await vi.advanceTimersByTimeAsync(5_000)
      polling.update(snapshot())
      await vi.advanceTimersByTimeAsync(1_000)
      expect(fetchSnapshot).toHaveBeenCalledTimes(2)
    })

    it("reschedules when the deadline changes", async () => {
      polling.update(snapshot("2026-12-12T12:00:08.000Z"))
      await vi.advanceTimersByTimeAsync(5_000)
      expect(fetchSnapshot).not.toHaveBeenCalled()
      await vi.advanceTimersByTimeAsync(3_000)
      expect(fetchSnapshot).toHaveBeenCalledOnce()
    })

    it("stops when the level changes", async () => {
      const next = snapshot()
      next.game.currentLevel = 2
      polling.update(next)
      await vi.advanceTimersByTimeAsync(20_000)
      expect(fetchSnapshot).not.toHaveBeenCalled()
    })

    it("stops when the round completes", async () => {
      const complete = snapshot()
      if (!complete.levels[1]) throw new Error("Missing level fixture")
      complete.levels[1].roundStatus = "level_complete"
      polling.update(complete)
      await vi.advanceTimersByTimeAsync(20_000)
      expect(fetchSnapshot).not.toHaveBeenCalled()
    })

    it("logs an unexpected request rejection and retries", async () => {
      const warn = vi
        .spyOn(gameClientLogger, "warn")
        .mockImplementation(() => null)
      fetchSnapshot.mockRejectedValueOnce(new Error("network"))
      await vi.advanceTimersByTimeAsync(5_000)
      expect(warn).toHaveBeenCalledWith(
        "Deadline snapshot request failed",
        expect.objectContaining({
          gameId: TEST_FIXTURES.gameId,
          error: "network",
        })
      )
      await vi.advanceTimersByTimeAsync(1_000)
      expect(fetchSnapshot).toHaveBeenCalledTimes(2)
    })
  })

  describe("when the deadline has already passed", () => {
    beforeEach(() => {
      vi.setSystemTime(new Date("2026-12-12T12:00:06.000Z"))
      polling.update(snapshot())
    })

    it("fetches immediately", async () => {
      await vi.advanceTimersByTimeAsync(0)
      expect(fetchSnapshot).toHaveBeenCalledOnce()
    })
  })

  describe("when the client clock moves backwards before the deadline", () => {
    beforeEach(() => {
      polling.update(snapshot())
      vi.setSystemTime(new Date("2026-12-12T11:59:58.000Z"))
    })

    it("waits until the adjusted deadline before fetching", async () => {
      await vi.advanceTimersByTimeAsync(5_000)
      expect(fetchSnapshot).not.toHaveBeenCalled()
      await vi.advanceTimersByTimeAsync(2_000)
      expect(fetchSnapshot).toHaveBeenCalledOnce()
    })
  })

  describe("when a snapshot request is still in flight", () => {
    let finish: () => void

    beforeEach(async () => {
      fetchSnapshot.mockImplementation(
        () =>
          new Promise<void>((resolve) => {
            finish = resolve
          })
      )
      polling.update(snapshot())
      await vi.advanceTimersByTimeAsync(5_000)
    })

    it("waits for the request to finish before scheduling a retry", async () => {
      await vi.advanceTimersByTimeAsync(20_000)
      expect(fetchSnapshot).toHaveBeenCalledOnce()
      finish()
      await vi.advanceTimersByTimeAsync(1_000)
      expect(fetchSnapshot).toHaveBeenCalledTimes(2)
    })

    it("does not retry after being stopped during the request", async () => {
      polling.stop()
      finish()
      await vi.advanceTimersByTimeAsync(20_000)
      expect(fetchSnapshot).toHaveBeenCalledOnce()
    })
  })
})
