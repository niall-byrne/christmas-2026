import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { LobbyReadyScreen } from "@/game/ui/components/lobby/screens/LobbyReadyScreen"

vi.mock("@/game/ui/components/common/GameScreenShell", () => ({
  GameScreenShell: ({
    title,
    readiness,
    children,
  }: {
    title: string
    readiness?: string
    children: React.ReactNode
  }) => (
    <main>
      <h1>{title}</h1>
      {readiness && <button>{readiness}</button>}
      <div>{children}</div>
    </main>
  ),
}))
vi.mock("@/game/ui/components/lobby/screens/LobbyOverviewScreen", () => ({
  LobbyOverviewScreen: () => <div>Overview</div>,
}))
vi.mock("@/game/ui/components/lobby/dialogs/LobbyWaitingDialog", () => ({
  LobbyWaitingDialog: () => <div>Waiting dialog</div>,
}))
vi.mock("@/game/ui/components/lobby/dialogs/LobbyCreateTeamDialog", () => ({
  LobbyCreateTeamDialog: () => <div>Create team dialog</div>,
}))
vi.mock("@/game/ui/components/lobby/dialogs/LobbyLeaveGameDialog", () => ({
  LobbyLeaveGameDialog: () => <div>Leave game dialog</div>,
}))

describe("LobbyReadyScreen", () => {
  afterEach(cleanup)

  const overview = {
    gameId: "game-1",
    snapshot: {} as never,
    identity: null,
    availableNames: [],
    canClaimName: false,
    mutationError: null,
    inFlight: false,
    countdown: null,
    countdownAnnouncement: "",
    onCreateTeam: vi.fn(),
    onSelectTeam: vi.fn(),
    onSelectPlayer: vi.fn(),
    onJoinTeam: vi.fn(),
    onClaim: vi.fn(),
    onLeaveGame: vi.fn(),
  }

  describe("with all ready dialogs open", () => {
    beforeEach(() => {
      render(
        <LobbyReadyScreen
          overview={overview}
          readiness="ready"
          inFlight={false}
          mutationError={null}
          waitingOpen
          createTeamOpen
          leaveGameOpen
          password="rudolph"
          teamName="North"
          teamColor="#991b1b"
          onReadiness={vi.fn()}
          onOpenLeaveGame={vi.fn()}
          onCloseWaiting={vi.fn()}
          onClearReadiness={vi.fn()}
          onCloseCreateTeam={vi.fn()}
          onTeamNameChange={vi.fn()}
          onTeamColorChange={vi.fn()}
          onSubmitCreateTeam={vi.fn()}
          onCloseLeaveGame={vi.fn()}
          onConfirmLeaveGame={vi.fn()}
        />
      )
    })

    it("renders readiness and overview", () => {
      expect(screen.getByRole("button", { name: "ready" })).toBeTruthy()
      expect(screen.getByText("Overview")).toBeTruthy()
    })

    it("shows Lobby in the header", () => {
      expect(screen.getByRole("heading", { name: "Lobby" })).toBeTruthy()
    })

    it("renders the waiting dialog", () => {
      expect(screen.getByText("Waiting dialog")).toBeTruthy()
    })

    it("renders the create-team dialog", () => {
      expect(screen.getByText("Create team dialog")).toBeTruthy()
    })

    it("renders the leave-game dialog", () => {
      expect(screen.getByText("Leave game dialog")).toBeTruthy()
    })
  })
})
