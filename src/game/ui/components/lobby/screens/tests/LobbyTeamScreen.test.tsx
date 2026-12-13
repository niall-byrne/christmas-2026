import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { LobbyTeamScreen } from "@/game/ui/components/lobby/screens/LobbyTeamScreen"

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
vi.mock("@/game/ui/components/lobby/components/LobbyTeamRoster", () => ({
  LobbyTeamRoster: () => <div>Team roster</div>,
}))
vi.mock("@/game/ui/components/lobby/dialogs/LobbyLeaveTeamDialog", () => ({
  LobbyLeaveTeamDialog: () => <div>Leave team dialog</div>,
}))

describe("LobbyTeamScreen", () => {
  afterEach(cleanup)

  const team = { teamId: "team-1", name: "North", color: "#991b1b", score: 0 }
  const player = {
    playerId: "player-1",
    name: "Alex",
    teamId: "team-1",
    ready: true,
  }

  describe("with the leave-team confirmation open", () => {
    beforeEach(() => {
      render(
        <LobbyTeamScreen
          team={team}
          players={[player]}
          identity={null}
          confirmLeave
          inFlight={false}
          mutationError={null}
          onBack={vi.fn()}
          onPlayer={vi.fn()}
          onOpenLeave={vi.fn()}
          onCloseLeave={vi.fn()}
          onConfirmLeave={vi.fn()}
        />
      )
    })

    it("renders the team title and roster", () => {
      expect(screen.getByRole("heading", { name: "North" })).toBeTruthy()
      expect(screen.getByText("Team roster")).toBeTruthy()
    })

    it("renders the leave-team confirmation", () => {
      expect(screen.getByText("Leave team dialog")).toBeTruthy()
    })
  })
})
