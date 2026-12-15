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
    deadline: string = TEST_FIXTURES.deadline,
    roundStatus:
      | "level_instructions"
      | "level_countdown"
      | "level_in_progress" = "level_in_progress"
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
          roundStatus,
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

  describe("when a Level One countdown is active", () => {
    let phase: "level_countdown" | "level_in_progress"

    beforeEach(async () => {
      phase = "level_countdown"
      fetchSnapshot.mockImplementation(async () => {
        phase = "level_in_progress"
      })
      polling.update(snapshot(TEST_FIXTURES.deadline, "level_countdown"))
      await vi.advanceTimersByTimeAsync(4_999)
    })

    it("does not fetch before the countdown deadline", () => {
      expect(fetchSnapshot).not.toHaveBeenCalled()
    })

    describe("at the countdown deadline", () => {
      beforeEach(async () => {
        await vi.advanceTimersByTimeAsync(1)
      })

      it("fetches once and consumes the in-progress transition", () => {
        expect(fetchSnapshot).toHaveBeenCalledOnce()
        expect(phase).toBe("level_in_progress")
      })
    })
  })

  describe("when a round is in progress", () => {
    beforeEach(async () => {
      polling.update(snapshot())
      await vi.advanceTimersByTimeAsync(4_999)
    })

    it("does not fetch before the deadline", () => {
      expect(fetchSnapshot).not.toHaveBeenCalled()
    })

    describe("at the round deadline", () => {
      beforeEach(async () => {
        await vi.advanceTimersByTimeAsync(1)
      })

      it("fetches once", () => {
        expect(fetchSnapshot).toHaveBeenCalledOnce()
      })
    })

    describe("after the deadline is reached", () => {
      let callCounts: number[]

      beforeEach(async () => {
        await vi.advanceTimersByTimeAsync(1)
        callCounts = [fetchSnapshot.mock.calls.length]
        for (const delay of [1_000, 2_000, 4_000, 8_000, 10_000, 10_000]) {
          await vi.advanceTimersByTimeAsync(delay - 1)
          callCounts.push(fetchSnapshot.mock.calls.length)
          await vi.advanceTimersByTimeAsync(1)
          callCounts.push(fetchSnapshot.mock.calls.length)
        }
      })

      it("retries at exponentially increasing intervals capped at ten seconds", () => {
        expect(callCounts).toEqual([1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7])
      })
    })

    describe("when a new revision has the same deadline", () => {
      beforeEach(async () => {
        await vi.advanceTimersByTimeAsync(1)
        polling.update(snapshot())
        await vi.advanceTimersByTimeAsync(1_000)
      })

      it("does not reset the retry schedule", () => {
        expect(fetchSnapshot).toHaveBeenCalledTimes(2)
      })
    })

    describe("when the deadline changes", () => {
      beforeEach(async () => {
        polling.update(snapshot("2026-12-12T12:00:08.000Z"))
        await vi.advanceTimersByTimeAsync(3_001)
      })

      it("fetches at the new deadline", () => {
        expect(fetchSnapshot).toHaveBeenCalledOnce()
      })
    })

    describe("when the level changes", () => {
      beforeEach(async () => {
        const next = snapshot()
        next.game.currentLevel = 2
        polling.update(next)
        await vi.advanceTimersByTimeAsync(20_000)
      })

      it("does not fetch", () => {
        expect(fetchSnapshot).not.toHaveBeenCalled()
      })
    })

    describe("when the round completes", () => {
      beforeEach(async () => {
        const complete = snapshot()
        if (!complete.levels[1]) throw new Error("Missing level fixture")
        complete.levels[1].roundStatus = "level_complete"
        polling.update(complete)
        await vi.advanceTimersByTimeAsync(20_000)
      })

      it("does not fetch", () => {
        expect(fetchSnapshot).not.toHaveBeenCalled()
      })
    })

    describe("when a snapshot request rejects", () => {
      let warn: ReturnType<typeof vi.spyOn>

      beforeEach(async () => {
        warn = vi.spyOn(gameClientLogger, "warn").mockImplementation(() => null)
        fetchSnapshot.mockRejectedValueOnce(new Error("network"))
        await vi.advanceTimersByTimeAsync(1)
        await vi.advanceTimersByTimeAsync(1_000)
      })

      it("logs the rejection", () => {
        expect(warn).toHaveBeenCalledWith(
          "Deadline snapshot request failed",
          expect.objectContaining({
            gameId: TEST_FIXTURES.gameId,
            error: "network",
          })
        )
      })

      it("retries after the rejection", () => {
        expect(fetchSnapshot).toHaveBeenCalledTimes(2)
      })
    })
  })

  describe("when the deadline has already passed", () => {
    beforeEach(async () => {
      vi.setSystemTime(new Date("2026-12-12T12:00:06.000Z"))
      polling.update(snapshot())
      await vi.advanceTimersByTimeAsync(0)
    })

    it("fetches immediately", () => {
      expect(fetchSnapshot).toHaveBeenCalledOnce()
    })
  })

  describe("when the client clock moves backwards before the deadline", () => {
    beforeEach(async () => {
      polling.update(snapshot())
      vi.setSystemTime(new Date("2026-12-12T11:59:58.000Z"))
      await vi.advanceTimersByTimeAsync(5_000)
    })

    it("does not fetch before the adjusted deadline", () => {
      expect(fetchSnapshot).not.toHaveBeenCalled()
    })

    describe("after the adjusted deadline", () => {
      beforeEach(async () => {
        await vi.advanceTimersByTimeAsync(2_000)
      })

      it("fetches once", () => {
        expect(fetchSnapshot).toHaveBeenCalledOnce()
      })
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

    describe("while the request remains unresolved", () => {
      beforeEach(async () => {
        await vi.advanceTimersByTimeAsync(20_000)
      })

      it("does not retry", () => {
        expect(fetchSnapshot).toHaveBeenCalledOnce()
      })
    })

    describe("when the request finishes", () => {
      beforeEach(async () => {
        finish()
        await vi.advanceTimersByTimeAsync(1_000)
      })

      it("schedules a retry", () => {
        expect(fetchSnapshot).toHaveBeenCalledTimes(2)
      })
    })

    describe("when polling stops during the request", () => {
      beforeEach(async () => {
        polling.stop()
        finish()
        await vi.advanceTimersByTimeAsync(20_000)
      })

      it("does not retry", () => {
        expect(fetchSnapshot).toHaveBeenCalledOnce()
      })
    })
  })
})
