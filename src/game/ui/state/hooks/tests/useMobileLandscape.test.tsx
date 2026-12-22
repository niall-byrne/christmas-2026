import { act, cleanup, renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { useMobileLandscape } from "@/game/ui/state/hooks/useMobileLandscape"

const originalMatchMedia = window.matchMedia

describe("useMobileLandscape", () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: originalMatchMedia,
    })
  })

  describe("when mobile landscape changes", () => {
    let hook: ReturnType<typeof renderHook<boolean, unknown>>
    let listener: (() => void) | undefined
    let removeEventListener: ReturnType<typeof vi.fn>

    beforeEach(() => {
      let matches = false
      const addEventListener = vi.fn(
        (_event: string, callback: () => void) => (listener = callback)
      )
      removeEventListener = vi.fn()

      Object.defineProperty(window, "matchMedia", {
        configurable: true,
        value: vi.fn((query: string) => ({
          get matches() {
            return matches
          },
          media: query,
          onchange: null,
          addEventListener,
          removeEventListener,
          addListener: vi.fn(),
          removeListener: vi.fn(),
          dispatchEvent: vi.fn(),
        })),
      })

      hook = renderHook(() => useMobileLandscape())
      matches = true
      act(() => listener?.())
    })

    it("reports the landscape orientation", () => {
      expect(hook.result.current).toBe(true)
    })

    it("removes the orientation listener on unmount", () => {
      hook.unmount()
      expect(removeEventListener).toHaveBeenCalledWith("change", listener)
    })
  })
})
