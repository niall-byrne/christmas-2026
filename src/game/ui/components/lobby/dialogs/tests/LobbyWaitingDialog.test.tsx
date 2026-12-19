import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { LobbyWaitingDialog } from "@/game/ui/components/lobby/dialogs/LobbyWaitingDialog"

describe("LobbyWaitingDialog", () => {
  afterEach(cleanup)

  it("renders an active countdown inside the waiting dialog", () => {
    render(
      <LobbyWaitingDialog
        onClose={vi.fn()}
        onClearReadiness={vi.fn()}
        mutationError={null}
        inFlight={false}
        countdown={15}
        countdownAnnouncement="Game starts in 15 seconds."
      />
    )

    expect(screen.getByRole("dialog")).toBeTruthy()
    expect(screen.getByText("Game starts in")).toBeTruthy()
    expect(screen.getByText("15")).toBeTruthy()
    expect(screen.getByRole("status").textContent).toBe(
      "Game starts in 15 seconds."
    )
  })

  it("does not close when the countdown backdrop is clicked", () => {
    const onClose = vi.fn()
    render(
      <LobbyWaitingDialog
        onClose={onClose}
        onClearReadiness={vi.fn()}
        mutationError={null}
        inFlight={false}
        countdown={15}
        countdownAnnouncement="Game starts in 15 seconds."
      />
    )

    const backdrop = screen.getByRole("presentation")
    fireEvent.mouseDown(backdrop)
    expect(onClose).not.toHaveBeenCalled()
  })

  it("styles the waiting action as a visible light-red button", () => {
    render(
      <LobbyWaitingDialog
        onClose={vi.fn()}
        onClearReadiness={vi.fn()}
        mutationError={null}
        inFlight={false}
        countdown={null}
        countdownAnnouncement=""
      />
    )

    const button = screen.getByRole("button", {
      name: "I'm not ready yet.",
    })
    expect(button.className).toContain("bg-red-100")
  })
})
