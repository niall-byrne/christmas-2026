import { act, cleanup, renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { useLevelOnePass } from "@/game/ui/state/hooks/levelOne/useLevelOnePass"

describe("useLevelOnePass", () => {
  afterEach(cleanup)

  describe("after a successful pass", () => {
    let onPass: () => Promise<{
      activeLyric: null
      queuedForPlayerId: string
      droppedDuplicate: boolean
    } | null>
    let onPrefetch: () => Promise<unknown>
    let state: ReturnType<typeof useLevelOnePass>

    beforeEach(async () => {
      onPass = vi.fn().mockResolvedValue({
        activeLyric: null,
        queuedForPlayerId: "player-2",
        droppedDuplicate: false,
      })
      onPrefetch = vi.fn().mockResolvedValue(undefined)
      const hook = renderHook(() => useLevelOnePass(onPass, onPrefetch))
      act(() => hook.result.current.setPassOpen(true))
      await act(async () => {
        await hook.result.current.confirmPass()
      })
      state = hook.result.current
    })

    it("calls the pass mutation", () => {
      expect(onPass).toHaveBeenCalledOnce()
    })

    it("closes the confirmation", () => {
      expect(state.passOpen).toBe(false)
    })

    it("prefetches the next lyric after a successful pass", () => {
      expect(onPrefetch).toHaveBeenCalledOnce()
    })
  })

  describe("after a rejected pass", () => {
    let state: ReturnType<typeof useLevelOnePass>

    beforeEach(async () => {
      const onPass = vi.fn().mockResolvedValue(null)
      const hook = renderHook(() => useLevelOnePass(onPass))
      act(() => hook.result.current.setPassOpen(true))
      await act(async () => {
        await hook.result.current.confirmPass()
      })
      state = hook.result.current
    })

    it("keeps the confirmation open", () => {
      expect(state.passOpen).toBe(true)
    })
  })
})
