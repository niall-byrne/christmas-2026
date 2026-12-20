import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { LobbyPlayerDetailsScreen } from "@/game/ui/components/lobby/screens/LobbyPlayerDetailsScreen"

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
vi.mock("@/game/ui/components/common/GamePlayerReadinessBadge", () => ({
  GamePlayerReadinessBadge: () => <div>Readiness badge</div>,
}))
vi.mock("@/game/ui/components/lobby/dialogs/LobbyRemovalVoteDialog", () => ({
  LobbyRemovalVoteDialog: () => <div>Removal dialog</div>,
}))

describe("LobbyPlayerDetailsScreen", () => {
  afterEach(cleanup)

  const team = { teamId: "team-1", name: "North", color: "#991b1b", score: 0 }
  const player = {
    playerId: "player-1",
    name: "Alex",
    teamId: "team-1",
    ready: true,
  }

  describe("with an approved removal vote", () => {
    beforeEach(() => {
      render(
        <LobbyPlayerDetailsScreen
          player={player}
          team={team}
          isLocal={false}
          voteStatus={{ pending: true, approved: true }}
          voteStatusLoading={false}
          voteStatusError={null}
          mutationError={null}
          inFlight={false}
          confirmRemoval={false}
          confirmRetract
          confirmLeaveTeam={false}
          onBack={vi.fn()}
          onRetryStatus={vi.fn()}
          onOpenRemovalConfirm={vi.fn()}
          onOpenRetractConfirm={vi.fn()}
          onCloseRemovalConfirm={vi.fn()}
          onCloseRetractConfirm={vi.fn()}
          onOpenLeaveTeam={vi.fn()}
          onCloseLeaveTeam={vi.fn()}
          onConfirmLeaveTeam={vi.fn()}
          onApproveRemoval={vi.fn()}
          onRetractRemoval={vi.fn()}
        />
      )
    })

    it("shows the retract vote action", () => {
      expect(
        screen.getByRole("button", { name: "Retract my approval" })
      ).toBeTruthy()
    })

    it("renders the retraction dialog", () => {
      expect(screen.getByText("Removal dialog")).toBeTruthy()
    })
  })

  describe("with a vote status error", () => {
    let onRetryStatus: () => void

    beforeEach(() => {
      onRetryStatus = vi.fn<() => void>()
      render(
        <LobbyPlayerDetailsScreen
          player={player}
          team={team}
          isLocal={false}
          voteStatus={null}
          voteStatusLoading={false}
          voteStatusError="Unavailable"
          mutationError={null}
          inFlight={false}
          confirmRemoval={false}
          confirmRetract={false}
          confirmLeaveTeam={false}
          onBack={vi.fn()}
          onRetryStatus={onRetryStatus}
          onOpenRemovalConfirm={vi.fn()}
          onOpenRetractConfirm={vi.fn()}
          onCloseRemovalConfirm={vi.fn()}
          onCloseRetractConfirm={vi.fn()}
          onOpenLeaveTeam={vi.fn()}
          onCloseLeaveTeam={vi.fn()}
          onConfirmLeaveTeam={vi.fn()}
          onApproveRemoval={vi.fn()}
          onRetractRemoval={vi.fn()}
        />
      )
      fireEvent.click(screen.getByRole("button", { name: "Retry" }))
    })

    it("shows the status error", () => {
      expect(screen.getByRole("alert").textContent).toBe("Unavailable")
    })

    it("retries vote status loading", () => {
      expect(onRetryStatus).toHaveBeenCalledOnce()
    })
  })
})
