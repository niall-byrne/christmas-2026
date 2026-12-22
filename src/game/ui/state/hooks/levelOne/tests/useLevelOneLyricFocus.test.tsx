import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { useLevelOneLyricFocus } from "@/game/ui/state/hooks/levelOne/useLevelOneLyricFocus"

const originalMatchMedia = window.matchMedia

function FocusHarness({ inFlight = false }: { inFlight?: boolean }) {
  const { answerInputRef, lyricPromptRef } = useLevelOneLyricFocus({
    activeLyricId: "lyric-1",
    activeLyricDrawnAt: "2026-12-12T12:00:00.000Z",
    inFlight,
  })

  return (
    <>
      <h2 ref={lyricPromptRef} tabIndex={-1}>
        Active lyric
      </h2>
      <label>
        Answer
        <input ref={answerInputRef} />
      </label>
    </>
  )
}

function mockMobile(matches: boolean) {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn((query: string) => ({
      matches,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  })
}

describe("useLevelOneLyricFocus", () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: originalMatchMedia,
    })
  })

  describe("on desktop", () => {
    beforeEach(() => {
      mockMobile(false)
      render(<FocusHarness />)
    })

    it("focuses the answer input", () => {
      expect(screen.getByLabelText("Answer")).toBe(document.activeElement)
    })
  })

  describe("on mobile", () => {
    beforeEach(() => {
      mockMobile(true)
      vi.spyOn(window, "scrollTo").mockImplementation(() => undefined)
      render(<FocusHarness />)
    })

    it("focuses the lyric without opening the keyboard", () => {
      expect(screen.getByRole("heading", { name: "Active lyric" })).toBe(
        document.activeElement
      )
    })

    it("scrolls to the top for the full lyric screen", () => {
      expect(window.scrollTo).toHaveBeenCalledWith({
        top: 0,
        behavior: "smooth",
      })
      expect(window.scrollTo).toHaveBeenCalled()
    })
  })

  describe("while a mutation is in flight", () => {
    beforeEach(() => {
      mockMobile(false)
      render(<FocusHarness inFlight />)
    })

    it("does not move focus to the input", () => {
      expect(screen.getByLabelText("Answer")).not.toBe(document.activeElement)
    })
  })
})
