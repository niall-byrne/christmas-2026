import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { LobbyCreateTeamDialog } from "@/game/ui/components/lobby/dialogs/LobbyCreateTeamDialog"

describe("LobbyCreateTeamDialog", () => {
  afterEach(cleanup)

  describe("when the team name changes", () => {
    let onTeamNameChange: (name: string) => void

    beforeEach(() => {
      onTeamNameChange = vi.fn<(name: string) => void>()
      render(
        <LobbyCreateTeamDialog
          teamName=""
          teamColor="#991b1b"
          mutationError={null}
          inFlight={false}
          onClose={vi.fn()}
          onTeamNameChange={onTeamNameChange}
          onTeamColorChange={vi.fn()}
          onSubmit={vi.fn()}
        />
      )
      fireEvent.change(screen.getByRole("textbox", { name: "Team name" }), {
        target: { value: "New team" },
      })
    })

    it("reports the changed team name", () => {
      expect(onTeamNameChange).toHaveBeenCalledWith("New team")
    })
  })

  describe("when the team color changes", () => {
    let onTeamColorChange: (color: string) => void

    beforeEach(() => {
      onTeamColorChange = vi.fn<(color: string) => void>()
      render(
        <LobbyCreateTeamDialog
          teamName=""
          teamColor="#991b1b"
          mutationError={null}
          inFlight={false}
          onClose={vi.fn()}
          onTeamNameChange={vi.fn()}
          onTeamColorChange={onTeamColorChange}
          onSubmit={vi.fn()}
        />
      )
      fireEvent.click(screen.getByRole("radio", { name: "Blue" }))
    })

    it("reports the changed team color", () => {
      expect(onTeamColorChange).toHaveBeenCalledWith("#1e40af")
    })
  })

  describe("when team creation returns a mutation error", () => {
    beforeEach(() => {
      render(
        <LobbyCreateTeamDialog
          teamName=""
          teamColor="#991b1b"
          mutationError="Team is full."
          inFlight={false}
          onClose={vi.fn()}
          onTeamNameChange={vi.fn()}
          onTeamColorChange={vi.fn()}
          onSubmit={vi.fn()}
        />
      )
    })

    it("shows the mutation error", () => {
      expect(screen.getByRole("alert").textContent).toBe("Team is full.")
    })
  })

  describe("when team creation is in flight", () => {
    beforeEach(() => {
      render(
        <LobbyCreateTeamDialog
          teamName=""
          teamColor="#991b1b"
          mutationError={null}
          inFlight={true}
          onClose={vi.fn()}
          onTeamNameChange={vi.fn()}
          onTeamColorChange={vi.fn()}
          onSubmit={vi.fn()}
        />
      )
    })

    it("disables the submit action", () => {
      expect(
        (screen.getByRole("button", { name: "Working…" }) as HTMLButtonElement)
          .disabled
      ).toBe(true)
    })
  })
})
