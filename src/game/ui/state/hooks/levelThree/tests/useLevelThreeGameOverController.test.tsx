import { act, cleanup, renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { useLevelThreeGameOverController } from "@/game/ui/state/hooks/levelThree/useLevelThreeGameOverController"

const TEST_FIXTURES = {
  gameId: "a1b2c3d4e5f6g7h8i9j0k1l2",
} as const

type ControllerHook = ReturnType<typeof renderController>

function renderController(rematchRevision = 1) {
  return renderHook(
    ({ revision }) =>
      useLevelThreeGameOverController({
        gameId: TEST_FIXTURES.gameId,
        cards: [],
        rematch: {
          gameId: "bbbbbbbbbbbbbbbbbbbbbbbb",
          password: "new-password",
        },
        rematchRevision: revision,
      }),
    { initialProps: { revision: rematchRevision } }
  )
}

describe("useLevelThreeGameOverController", () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  describe("by default", () => {
    let hook: ControllerHook

    beforeEach(() => {
      hook = renderController()
    })

    it("closes Play Again", () => {
      expect(hook.result.current.playAgainOpen).toBe(false)
    })

    it("shows the recap story", () => {
      expect(hook.result.current.storyVisible).toBe(true)
    })
  })

  describe("when Play Again is opened and closed", () => {
    let hook: ControllerHook

    beforeEach(() => {
      hook = renderController()
      act(() => hook.result.current.openPlayAgain())
    })

    it("opens the dialog", () => {
      expect(hook.result.current.playAgainOpen).toBe(true)
    })

    describe("when the dialog is closed", () => {
      beforeEach(() => {
        act(() => hook.result.current.closePlayAgain())
      })

      it("closes the dialog", () => {
        expect(hook.result.current.playAgainOpen).toBe(false)
      })
    })
  })

  describe("when a rematch notification is dismissed", () => {
    let hook: ReturnType<typeof renderController>

    beforeEach(() => {
      hook = renderController(10)
      act(() => hook.result.current.declineRematch())
    })

    it("hides the dismissed notification", () => {
      expect(hook.result.current.pendingRematch).toBeNull()
    })

    describe("when the server republishes the rematch", () => {
      beforeEach(() => {
        hook.rerender({ revision: 11 })
      })

      it("shows the notification again", () => {
        expect(hook.result.current.pendingRematch).toEqual({
          gameId: "bbbbbbbbbbbbbbbbbbbbbbbb",
          password: "new-password",
        })
      })
    })
  })

  describe("when another player retries an existing rematch", () => {
    let hook: ReturnType<typeof renderController>

    beforeEach(() => {
      hook = renderController(10)
      act(() => {
        hook.result.current.stageRematch(
          "bbbbbbbbbbbbbbbbbbbbbbbb",
          "new-password"
        )
      })
      act(() => hook.result.current.declineRematch())
      hook.rerender({ revision: 11 })
    })

    it("prioritizes the newly published server revision", () => {
      expect(hook.result.current.pendingRematch).toEqual({
        gameId: "bbbbbbbbbbbbbbbbbbbbbbbb",
        password: "new-password",
      })
    })
  })

  describe("when a rematch becomes available", () => {
    let hook: ControllerHook

    beforeEach(() => {
      hook = renderController()
      act(() => {
        hook.result.current.stageRematch(
          "bbbbbbbbbbbbbbbbbbbbbbbb",
          "new-password"
        )
      })
    })

    it("offers a confirmation instead of redirecting immediately", () => {
      expect(hook.result.current.pendingRematch).toEqual({
        gameId: "bbbbbbbbbbbbbbbbbbbbbbbb",
        password: "new-password",
      })
    })
  })

  describe("when the recap story is toggled", () => {
    let hook: ControllerHook

    beforeEach(() => {
      hook = renderController()
      act(() => hook.result.current.toggleStory())
    })

    it("hides the story", () => {
      expect(hook.result.current.storyVisible).toBe(false)
    })
  })

  describe("when ArrowRight selects the next tab", () => {
    let hook: ControllerHook
    let nextTab: HTMLButtonElement
    let preventDefault: ReturnType<typeof vi.fn>

    beforeEach(() => {
      hook = renderController()
      nextTab = { focus: vi.fn() } as unknown as HTMLButtonElement
      preventDefault = vi.fn()
      act(() => hook.result.current.registerTab(1, nextTab))
      act(() =>
        hook.result.current.handleTabKeyDown(
          { key: "ArrowRight", preventDefault } as never,
          0
        )
      )
    })

    it("selects Card Delivery", () => {
      expect(hook.result.current.activeTab).toBe("Card Delivery")
    })

    it("prevents the arrow key default behavior", () => {
      expect(preventDefault).toHaveBeenCalledOnce()
    })

    it("focuses the selected tab", () => {
      expect(nextTab.focus).toHaveBeenCalledOnce()
    })
  })

  describe("when an unrelated key is pressed", () => {
    let hook: ControllerHook
    let preventDefault: ReturnType<typeof vi.fn>

    beforeEach(() => {
      hook = renderController()
      preventDefault = vi.fn()
      act(() =>
        hook.result.current.handleTabKeyDown(
          { key: "Enter", preventDefault } as never,
          0
        )
      )
    })

    it("keeps the current tab selected", () => {
      expect(hook.result.current.activeTab).toBe("Team Scores")
    })

    it("does not prevent the key default behavior", () => {
      expect(preventDefault).not.toHaveBeenCalled()
    })
  })
})
