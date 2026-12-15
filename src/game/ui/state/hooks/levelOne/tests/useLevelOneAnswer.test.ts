import { act, cleanup, renderHook } from "@testing-library/react"
import type { FormEvent } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { gameSoundEvents } from "@/game/ui/sound/gameSoundEventGenerator"
import { useLevelOneAnswer } from "@/game/ui/state/hooks/levelOne/useLevelOneAnswer"

describe("useLevelOneAnswer", () => {
  const TEST_FIXTURES = {
    gameId: "game-1",
  } as const

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  function formEvent(): FormEvent<HTMLFormElement> {
    return { preventDefault: vi.fn() } as unknown as FormEvent<HTMLFormElement>
  }

  describe("when the submitted answer is empty", () => {
    let onAnswer: (answer: string) => Promise<{
      correct: boolean
      award: number
      teamScore: number
      tier: string | null
    } | null>
    let state: ReturnType<typeof useLevelOneAnswer>

    beforeEach(async () => {
      onAnswer = vi.fn<
        (answer: string) => Promise<{
          correct: boolean
          award: number
          teamScore: number
          tier: string | null
        } | null>
      >()
      const hook = renderHook(() =>
        useLevelOneAnswer(TEST_FIXTURES.gameId, onAnswer)
      )
      await act(async () => {
        await hook.result.current.submitAnswer(formEvent())
      })
      state = hook.result.current
    })

    it("does not call the mutation", () => {
      expect(onAnswer).not.toHaveBeenCalled()
    })

    it("shows the required-answer error", () => {
      expect(state.answerError).toBe("Enter an answer.")
    })
  })

  describe("when the submitted answer is correct", () => {
    let onAnswer: (answer: string) => Promise<{
      correct: boolean
      award: number
      teamScore: number
      tier: string | null
    } | null>
    let onPrefetch: () => Promise<unknown>
    let state: ReturnType<typeof useLevelOneAnswer>

    beforeEach(async () => {
      onAnswer = vi.fn().mockResolvedValue({
        correct: true,
        award: 150,
        teamScore: 150,
        tier: "gold",
      })
      vi.spyOn(gameSoundEvents, "success")
      onPrefetch = vi.fn().mockResolvedValue(undefined)
      const hook = renderHook(() =>
        useLevelOneAnswer(TEST_FIXTURES.gameId, onAnswer, onPrefetch)
      )
      act(() => hook.result.current.setAnswer("  Silent  Night  "))
      await act(async () => {
        await hook.result.current.submitAnswer(formEvent())
      })
      state = hook.result.current
    })

    it("submits the trimmed answer", () => {
      expect(onAnswer).toHaveBeenCalledWith("Silent  Night")
    })

    it("clears the answer and shows award feedback", () => {
      expect(state.answer).toBe("")
      expect(state.feedback).toBe("Correct — 150 points awarded!")
    })

    it("publishes the correct-answer sound", () => {
      expect(gameSoundEvents.success).toHaveBeenCalledWith(TEST_FIXTURES.gameId)
    })

    it("prefetches the next lyric after a correct answer", () => {
      expect(onPrefetch).toHaveBeenCalledOnce()
    })
  })

  describe("when the submitted answer is incorrect", () => {
    let onAnswer: (answer: string) => Promise<{
      correct: boolean
      award: number
      teamScore: number
      tier: string | null
    } | null>
    let state: ReturnType<typeof useLevelOneAnswer>

    beforeEach(async () => {
      onAnswer = vi.fn().mockResolvedValue({
        correct: false,
        award: 0,
        teamScore: 100,
        tier: null,
      })
      vi.spyOn(gameSoundEvents, "failure")
      const hook = renderHook(() =>
        useLevelOneAnswer(TEST_FIXTURES.gameId, onAnswer)
      )
      act(() => hook.result.current.setAnswer("Wrong lyric"))
      await act(async () => {
        await hook.result.current.submitAnswer(formEvent())
      })
      state = hook.result.current
    })

    it("preserves the submitted answer", () => {
      expect(state.answer).toBe("Wrong lyric")
    })

    it("shows incorrect-answer feedback", () => {
      expect(state.answerError).toBe("Not quite. Try again.")
    })

    it("publishes the wrong-answer sound", () => {
      expect(gameSoundEvents.failure).toHaveBeenCalledWith(TEST_FIXTURES.gameId)
    })
  })
})
