import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { GameModal } from "@/game/ui/components/common/GameModal"

describe("GameModal", () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  describe("when a modal opens", () => {
    let onClose: () => void

    beforeEach(() => {
      onClose = vi.fn<() => void>()
      render(
        <>
          <button>Outside</button>
          <GameModal title="Confirm action" onClose={onClose}>
            <button>First</button>
            <button>Last</button>
          </GameModal>
        </>
      )
    })

    it("marks the dialog as modal and focuses the first enabled control", () => {
      expect(screen.getByRole("dialog").getAttribute("aria-modal")).toBe("true")
      expect(screen.getByRole("button", { name: "First" })).toBe(
        document.activeElement
      )
    })

    it("closes when Escape is pressed", () => {
      fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" })
      expect(onClose).toHaveBeenCalledOnce()
    })
  })

  describe("when Tab wraps forward from the final control", () => {
    beforeEach(() => {
      vi.spyOn(HTMLElement.prototype, "getClientRects").mockReturnValue([
        {
          width: 1,
          height: 1,
          top: 0,
          left: 0,
          right: 1,
          bottom: 1,
          x: 0,
          y: 0,
          toJSON: () => ({}),
        },
      ] as unknown as DOMRectList)
      render(
        <GameModal title="Confirm action">
          <button>First</button>
          <button>Last</button>
        </GameModal>
      )
      const dialog = screen.getByRole("dialog")
      screen.getByRole("button", { name: "Last" }).focus()
      fireEvent.keyDown(dialog, { key: "Tab" })
    })

    it("moves focus to the first control", () => {
      expect((document.activeElement as HTMLElement).textContent).toBe("First")
    })
  })

  describe("when Shift+Tab wraps backward from the first control", () => {
    beforeEach(() => {
      vi.spyOn(HTMLElement.prototype, "getClientRects").mockReturnValue([
        {
          width: 1,
          height: 1,
          top: 0,
          left: 0,
          right: 1,
          bottom: 1,
          x: 0,
          y: 0,
          toJSON: () => ({}),
        },
      ] as unknown as DOMRectList)
      render(
        <GameModal title="Confirm action">
          <button>First</button>
          <button>Last</button>
        </GameModal>
      )
      const dialog = screen.getByRole("dialog")
      screen.getByRole("button", { name: "First" }).focus()
      fireEvent.keyDown(dialog, { key: "Tab", shiftKey: true })
    })

    it("moves focus to the last control", () => {
      expect((document.activeElement as HTMLElement).textContent).toBe("Last")
    })
  })

  describe("when a child control is clicked", () => {
    let onClose: () => void

    beforeEach(() => {
      onClose = vi.fn<() => void>()
      render(
        <GameModal title="Confirm action" onClose={onClose}>
          <button>Inside</button>
        </GameModal>
      )
      fireEvent.mouseDown(screen.getByRole("button", { name: "Inside" }))
    })

    it("does not close the modal", () => {
      expect(onClose).not.toHaveBeenCalled()
    })
  })

  describe("when the modal backdrop is clicked", () => {
    let onClose: () => void

    beforeEach(() => {
      onClose = vi.fn<() => void>()
      render(
        <GameModal title="Confirm action" onClose={onClose}>
          <button>Inside</button>
        </GameModal>
      )
      fireEvent.mouseDown(screen.getByRole("presentation"))
    })

    it("does not close the modal", () => {
      expect(onClose).not.toHaveBeenCalled()
    })
  })

  describe("when a modal has no enabled controls", () => {
    beforeEach(() => {
      render(
        <GameModal title="No controls">
          <p>Read only</p>
        </GameModal>
      )
      fireEvent.keyDown(screen.getByRole("dialog"), { key: "Tab" })
    })

    it("keeps focus on the dialog", () => {
      expect(screen.getByRole("dialog")).toBe(document.activeElement)
    })
  })
})
