import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { GameScreenShell } from "@/game/ui/components/common/GameScreenShell"
import { GameConfirmationDialog } from "@/game/ui/components/common/GameConfirmationDialog"

vi.mock("@/ui/components/primitives/accessibility", () => ({
  AccessibilityToggle: () => <button>Toggle text size</button>,
}))

describe("GameScreenShell", () => {
  afterEach(cleanup)

  it("places countdown before the large-text toggle in hide-title headers", () => {
    render(
      <GameScreenShell
        title="Level 1"
        hideTitle
        headerStatus={<span>30 seconds remaining!</span>}
      >
        <p>Content</p>
      </GameScreenShell>
    )

    const countdown = screen.getByText("30 seconds remaining!")
    const largeText = screen.getByRole("button", { name: "Toggle text size" })
    expect(
      countdown.compareDocumentPosition(largeText) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()
  })

  describe("with no readiness state", () => {
    beforeEach(() => {
      render(
        <GameScreenShell title="Lobby">
          <p>Content</p>
        </GameScreenShell>
      )
    })

    it("renders the title and content", () => {
      expect(screen.getByRole("heading", { name: "Lobby" })).toBeTruthy()
      expect(screen.getByText("Content")).toBeTruthy()
    })

    it("renders the accessibility control", () => {
      expect(
        screen.getByRole("button", { name: "Toggle text size" })
      ).toBeTruthy()
    })

    describe("when the mobile game controls menu is closed", () => {
      it("marks the menu as collapsed", () => {
        expect(
          screen
            .getByRole("button", { name: "Open game menu" })
            .getAttribute("aria-expanded")
        ).toBe("false")
      })
    })

    describe("when the mobile game controls menu is opened", () => {
      beforeEach(() => {
        fireEvent.click(screen.getByRole("button", { name: "Open game menu" }))
      })

      it("shows expanded game controls", () => {
        const menu = screen.getByRole("button", { name: "Close game menu" })
        expect(menu.getAttribute("aria-expanded")).toBe("true")
      })
    })
  })

  describe("with a player identity", () => {
    beforeEach(() => {
      render(
        <GameScreenShell title="Level 1" identityLabel="Alex">
          <p>Content</p>
        </GameScreenShell>
      )
    })

    it("places the player identity below the screen title", () => {
      const title = screen.getByRole("heading", { name: "Level 1" })
      const identity = screen.getByText("Playing as: Alex")
      expect(
        title.compareDocumentPosition(identity) &
          Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy()
      expect(identity.className).not.toContain("border")
    })
  })

  describe("with the ready readiness state", () => {
    let onReadiness: () => void

    beforeEach(() => {
      onReadiness = vi.fn<() => void>()
      render(
        <GameScreenShell
          title="Lobby"
          readiness="ready"
          onReadiness={onReadiness}
        >
          <p>Content</p>
        </GameScreenShell>
      )
      fireEvent.click(screen.getByRole("button", { name: "READY!" }))
    })

    it("calls the readiness callback", () => {
      expect(onReadiness).toHaveBeenCalledOnce()
    })

    it("styles the ready action as green", () => {
      expect(
        screen.getByRole("button", { name: "READY!" }).className
      ).toContain("bg-emerald-50")
    })

    it("keeps readiness outside the mobile controls menu", () => {
      const readiness = screen.getByRole("button", { name: "READY!" })
      expect(readiness.closest("#game-header-controls")).toBeNull()
    })
  })

  describe("with header status on a narrow large-text layout", () => {
    beforeEach(() => {
      render(
        <GameScreenShell
          title="Architect Level 1"
          headerStatus={
            <div>
              <span>Teammate: 2 solved · Active lyric</span>
              <strong>30 seconds remaining!</strong>
            </div>
          }
        >
          <p>Content</p>
        </GameScreenShell>
      )
      document.documentElement.classList.add("accessibility-large")
    })

    afterEach(() => {
      document.documentElement.classList.remove("accessibility-large")
    })

    it("keeps header status visible", () => {
      expect(screen.getByText("Teammate: 2 solved · Active lyric")).toBeTruthy()
      expect(screen.getByText("30 seconds remaining!")).toBeTruthy()
    })
  })

  describe("with the waiting readiness state", () => {
    beforeEach(() => {
      render(
        <GameScreenShell title="Lobby" readiness="waiting" readinessDisabled>
          <p>Content</p>
        </GameScreenShell>
      )
    })

    it("uses the waiting label and disables readiness", () => {
      expect(
        screen
          .getByRole("button", { name: "WAITING…" })
          .hasAttribute("disabled")
      ).toBe(true)
    })
  })
})

describe("GameConfirmationDialog", () => {
  afterEach(cleanup)

  describe("when confirmation is submitted", () => {
    let onConfirm: () => void

    beforeEach(() => {
      onConfirm = vi.fn<() => void>()
      render(
        <GameConfirmationDialog
          title="Leave"
          confirmLabel="Confirm"
          cancelLabel="Cancel"
          confirmVariant="destructive"
          onClose={vi.fn()}
          onConfirm={onConfirm}
          error={<p role="alert">Try again</p>}
        >
          <p>Are you sure?</p>
        </GameConfirmationDialog>
      )
      fireEvent.click(screen.getByRole("button", { name: "Confirm" }))
    })

    it("calls the confirm callback", () => {
      expect(onConfirm).toHaveBeenCalledOnce()
    })
  })

  describe("when confirmation is cancelled", () => {
    let onClose: () => void

    beforeEach(() => {
      onClose = vi.fn<() => void>()
      render(
        <GameConfirmationDialog
          title="Leave"
          confirmLabel="Confirm"
          cancelLabel="Cancel"
          confirmVariant="destructive"
          onClose={onClose}
          onConfirm={vi.fn()}
          error={<p role="alert">Try again</p>}
        >
          <p>Are you sure?</p>
        </GameConfirmationDialog>
      )
      fireEvent.click(screen.getByRole("button", { name: "Cancel" }))
    })

    it("calls the close callback", () => {
      expect(onClose).toHaveBeenCalledOnce()
    })
  })

  describe("when dialog content and an error are provided", () => {
    beforeEach(() => {
      render(
        <GameConfirmationDialog
          title="Leave"
          confirmLabel="Confirm"
          cancelLabel="Cancel"
          onClose={vi.fn()}
          onConfirm={vi.fn()}
          error="Try again"
        >
          <p>Are you sure?</p>
        </GameConfirmationDialog>
      )
    })

    it("renders the content", () => {
      expect(screen.getByText("Are you sure?")).toBeTruthy()
    })

    it("renders the error", () => {
      expect(screen.getByRole("alert").textContent).toBe("Try again")
    })
  })

  describe("while confirmation is in flight", () => {
    beforeEach(() => {
      render(
        <GameConfirmationDialog
          title="Leave"
          confirmLabel="Confirm"
          cancelLabel="Cancel"
          inFlight
          onClose={vi.fn()}
          onConfirm={vi.fn()}
        >
          <p>Are you sure?</p>
        </GameConfirmationDialog>
      )
    })

    it("disables the confirm action", () => {
      expect(
        (screen.getByRole("button", { name: "Confirm" }) as HTMLButtonElement)
          .disabled
      ).toBe(true)
    })
  })
})
