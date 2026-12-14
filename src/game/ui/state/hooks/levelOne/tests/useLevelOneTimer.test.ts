import { cleanup, renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { GameReadResponse } from "@/contracts/game/api/data/game"
import { useLevelOneTimer } from "@/game/ui/state/hooks/levelOne/useLevelOneTimer"

describe("useLevelOneTimer", () => {
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  function snapshot(roundEndsAt: string): GameReadResponse {
    return {
      game: {
        gameId: "game-1",
        name: "Game",
        revision: 1,
        createdAt: "2026-12-12T12:00:00.000Z",
        currentLevel: 1,
        recipients: [],
      },
      teams: [],
      players: [],
      lobby: { readinessByPlayerId: {} },
      levels: {
        1: {
          roundStatus: "level_in_progress",
          roundStartedAt: "2026-12-12T12:00:00.000Z",
          roundEndsAt,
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

  describe("after the round deadline has passed", () => {
    let state: ReturnType<typeof useLevelOneTimer>

    beforeEach(() => {
      vi.useFakeTimers()
      vi.setSystemTime(new Date("2026-12-12T12:02:01.000Z"))
      const hook = renderHook(() =>
        useLevelOneTimer(snapshot("2026-12-12T12:02:00.000Z"), 0)
      )
      state = hook.result.current
    })

    it("reports zero remaining seconds", () => {
      expect(state.remainingSeconds).toBe(0)
    })

    it("renders round-complete copy", () => {
      expect(state.countdownText).toBe("Round complete")
      expect(state.countdownVariant).toBe("complete")
    })
  })

  describe("during the final 30 seconds", () => {
    let state: ReturnType<typeof useLevelOneTimer>

    beforeEach(() => {
      vi.useFakeTimers()
      vi.setSystemTime(new Date("2026-12-12T12:01:30.000Z"))
      const hook = renderHook(() =>
        useLevelOneTimer(snapshot("2026-12-12T12:02:00.000Z"), 0)
      )
      state = hook.result.current
    })

    it("reports 30 remaining seconds", () => {
      expect(state.remainingSeconds).toBe(30)
    })

    it("renders urgent copy", () => {
      expect(state.countdownText).toBe("30 seconds remaining!")
      expect(state.countdownVariant).toBe("urgent")
    })
  })
})
