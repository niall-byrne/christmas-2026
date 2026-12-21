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
      const backdrop = screen.getByRole("presentation")
      expect(backdrop.className).toContain("items-center")
      expect(backdrop.className).toContain("justify-center")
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

  describe("when keyboard focus reaches modal boundaries", () => {
    let dialog: HTMLElement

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
      dialog = screen.getByRole("dialog")
      screen.getByRole("button", { name: "Last" }).focus()
      fireEvent.keyDown(dialog, { key: "Tab" })
    })

    it("wraps forward focus to the first control", () => {
      expect((document.activeElement as HTMLElement).textContent).toBe("First")
    })

    it("wraps backward focus to the last control", () => {
      screen.getByRole("button", { name: "First" }).focus()
      fireEvent.keyDown(dialog, { key: "Tab", shiftKey: true })
      expect((document.activeElement as HTMLElement).textContent).toBe("Last")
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
    })

    it("does not close when a child control is clicked", () => {
      fireEvent.mouseDown(screen.getByRole("button", { name: "Inside" }))
      expect(onClose).not.toHaveBeenCalled()
    })

    it("does not close when the backdrop receives the click", () => {
      fireEvent.mouseDown(screen.getByRole("presentation"))
      expect(onClose).not.toHaveBeenCalled()
    })
  })

  describe("when the backdrop receives a click", () => {
    it("does not close the modal", () => {
      const onClose = vi.fn<() => void>()
      render(
        <GameModal title="Countdown" onClose={onClose}>
          <button>Wait</button>
        </GameModal>
      )

      fireEvent.mouseDown(screen.getByRole("presentation"))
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
