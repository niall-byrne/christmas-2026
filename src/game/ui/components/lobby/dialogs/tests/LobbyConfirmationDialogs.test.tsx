import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { LobbyLeaveGameDialog } from "@/game/ui/components/lobby/dialogs/LobbyLeaveGameDialog"
import { LobbyRemovalVoteDialog } from "@/game/ui/components/lobby/dialogs/LobbyRemovalVoteDialog"

describe("LobbyLeaveGameDialog", () => {
  afterEach(cleanup)

  describe("when leave-game confirmation is idle", () => {
    let onConfirm: () => void

    beforeEach(() => {
      onConfirm = vi.fn<() => void>()
      render(
        <LobbyLeaveGameDialog
          mutationError={null}
          inFlight={false}
          onClose={vi.fn()}
          onConfirm={onConfirm}
        />
      )
      fireEvent.click(screen.getByRole("button", { name: "Leave game" }))
    })

    it("renders leave copy and forwards confirmation", () => {
      expect(onConfirm).toHaveBeenCalledOnce()
      expect(screen.getByRole("button", { name: "Cancel" })).toBeTruthy()
    })
  })

  describe("when leave-game confirmation is in flight", () => {
    beforeEach(() => {
      render(
        <LobbyLeaveGameDialog
          mutationError="Unable to leave."
          inFlight={true}
          onClose={vi.fn()}
          onConfirm={vi.fn()}
        />
      )
    })

    it("disables confirmation and shows the mutation error", () => {
      expect(
        (screen.getByRole("button", { name: "Working…" }) as HTMLButtonElement)
          .disabled
      ).toBe(true)
      expect(screen.getByRole("alert").textContent).toBe("Unable to leave.")
    })
  })
})

describe("LobbyRemovalVoteDialog", () => {
  afterEach(cleanup)

  describe("when approving removal", () => {
    let onConfirm: () => void

    beforeEach(() => {
      onConfirm = vi.fn<() => void>()
      render(
        <LobbyRemovalVoteDialog
          action="approve"
          mutationError={null}
          inFlight={false}
          onClose={vi.fn()}
          onConfirm={onConfirm}
        />
      )
      fireEvent.click(screen.getByRole("button", { name: "Submit vote" }))
    })

    it("renders approval copy and forwards confirmation", () => {
      expect(onConfirm).toHaveBeenCalledOnce()
      expect(
        screen.getByText(
          "This is an approval vote. One approval does not immediately remove the player; every eligible player must approve."
        )
      ).toBeTruthy()
    })
  })

  describe("when retracting removal", () => {
    let onClose: () => void

    beforeEach(() => {
      onClose = vi.fn<() => void>()
      render(
        <LobbyRemovalVoteDialog
          action="retract"
          mutationError="Vote already changed."
          inFlight={true}
          onClose={onClose}
          onConfirm={vi.fn()}
        />
      )
      fireEvent.click(screen.getByRole("button", { name: "Cancel" }))
    })

    it("renders retract copy and cancellation", () => {
      expect(onClose).toHaveBeenCalledOnce()
      expect(screen.getByRole("alert").textContent).toBe(
        "Vote already changed."
      )
      expect(
        (screen.getByRole("button", { name: "Working…" }) as HTMLButtonElement)
          .disabled
      ).toBe(true)
    })
  })
})
