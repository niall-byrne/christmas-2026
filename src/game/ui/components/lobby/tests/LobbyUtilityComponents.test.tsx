import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { LobbyClaimOptions } from "@/game/ui/components/lobby/components/LobbyClaimOptions"
import { LobbyTeamHeading } from "@/game/ui/components/lobby/components/LobbyTeamHeading"
import { LobbyLeaveTeamDialog } from "@/game/ui/components/lobby/dialogs/LobbyLeaveTeamDialog"
import { LobbyRecoveryScreen } from "@/game/ui/components/lobby/screens/LobbyRecoveryScreen"
import { LobbyUnavailableScreen } from "@/game/ui/components/lobby/screens/LobbyUnavailableScreen"

vi.mock("@/game/ui/components/common/GameScreenShell", () => ({
  GameScreenShell: ({
    title,
    children,
  }: {
    title: string
    children: React.ReactNode
  }) => (
    <main>
      <h1>{title}</h1>
      {children}
    </main>
  ),
}))

vi.mock("@/game/ui/components/common/GameModal", () => ({
  GameModal: ({
    title,
    children,
  }: {
    title: string
    children: React.ReactNode
  }) => (
    <section>
      <h2>{title}</h2>
      {children}
    </section>
  ),
}))

describe("LobbyUtilityComponents", () => {
  afterEach(cleanup)

  describe("when lobby synchronization is recoverable", () => {
    const onRetry = vi.fn<() => void>()

    beforeEach(() => {
      onRetry.mockReset()
      render(<LobbyRecoveryScreen inFlight={false} onRetry={onRetry} />)
      fireEvent.click(screen.getByRole("button", { name: "Retry" }))
    })

    it("runs the retry action", () => {
      expect(onRetry).toHaveBeenCalledOnce()
    })
  })

  describe("while lobby synchronization is retrying", () => {
    beforeEach(() => {
      render(<LobbyRecoveryScreen inFlight={true} onRetry={vi.fn()} />)
    })

    it("disables the retry control", () => {
      const retryButton = screen.getByRole("button", {
        name: "Working…",
      }) as HTMLButtonElement

      expect(retryButton.disabled).toBe(true)
    })
  })

  describe("when the lobby is unavailable", () => {
    const onRetry = vi.fn<() => void>()

    beforeEach(() => {
      onRetry.mockReset()
      render(<LobbyUnavailableScreen onRetry={onRetry} />)
      fireEvent.click(screen.getByRole("button", { name: "Retry" }))
    })

    it("runs the unavailable-room retry", () => {
      expect(onRetry).toHaveBeenCalledOnce()
    })
  })

  describe("when no names remain to claim", () => {
    beforeEach(() => {
      render(
        <LobbyClaimOptions
          names={[]}
          onClaim={vi.fn()}
          error="Name conflict"
          inFlight={false}
        />
      )
    })

    it("shows the empty state and mutation error", () => {
      expect(
        screen.getByText("There are no available names left.")
      ).toBeTruthy()
      expect(screen.getByRole("alert").textContent).toBe("Name conflict")
    })
  })

  describe("when a team heading is selectable", () => {
    const onOpen = vi.fn<() => void>()

    beforeEach(() => {
      onOpen.mockReset()
      render(
        <LobbyTeamHeading
          team={{ name: "North", color: "#991b1b" }}
          onOpen={onOpen}
        />
      )
      fireEvent.click(screen.getByRole("button", { name: /North/ }))
    })

    it("opens the team", () => {
      expect(onOpen).toHaveBeenCalledOnce()
    })
  })

  describe("when a team heading is not selectable", () => {
    beforeEach(() => {
      render(<LobbyTeamHeading team={{ name: "Custom", color: "#123456" }} />)
    })

    it("renders a custom color label without a button", () => {
      expect(screen.getByText("Team color: Custom")).toBeTruthy()
      expect(screen.queryByRole("button")).toBeNull()
    })
  })

  describe("when leaving a team is in flight", () => {
    beforeEach(() => {
      render(
        <LobbyLeaveTeamDialog
          mutationError="Unable to leave team."
          inFlight={true}
          onClose={vi.fn()}
          onConfirm={vi.fn()}
        />
      )
    })

    it("disables confirmation and shows the mutation error", () => {
      const confirmButton = screen.getByRole("button", {
        name: "Working…",
      }) as HTMLButtonElement

      expect(confirmButton.disabled).toBe(true)
      expect(screen.getByRole("alert").textContent).toBe(
        "Unable to leave team."
      )
    })
  })

  describe("when leave-team confirmation is idle", () => {
    const onConfirm = vi.fn<() => void>()

    beforeEach(() => {
      onConfirm.mockReset()
      render(
        <LobbyLeaveTeamDialog
          mutationError={null}
          inFlight={false}
          onClose={vi.fn()}
          onConfirm={onConfirm}
        />
      )
      fireEvent.click(screen.getByRole("button", { name: "Leave team" }))
    })

    it("forwards confirmation", () => {
      expect(onConfirm).toHaveBeenCalledOnce()
    })
  })
})
