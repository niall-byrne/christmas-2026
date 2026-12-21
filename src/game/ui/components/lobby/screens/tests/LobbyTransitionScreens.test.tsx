import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { LobbyClaimScreen } from "@/game/ui/components/lobby/screens/LobbyClaimScreen"
import { LobbyLoadingScreen } from "@/game/ui/components/lobby/screens/LobbyLoadingScreen"
import { LobbyStartedScreen } from "@/game/ui/components/lobby/screens/LobbyStartedScreen"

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
vi.mock("@/game/ui/components/messages/GameMessageToastStack", () => ({
  GameMessageToastStack: () => <div>Message toasts</div>,
}))

describe("LobbyTransitionScreens", () => {
  afterEach(cleanup)

  describe("while lobby data is loading", () => {
    beforeEach(() => {
      render(<LobbyLoadingScreen />)
    })

    it("renders a loading status", () => {
      expect(screen.getByRole("status").textContent).toContain("Loading")
    })
  })

  describe("after the game starts", () => {
    beforeEach(() => {
      render(<LobbyStartedScreen gameId="game-1" />)
    })

    it("renders the started announcement", () => {
      expect(screen.getByText("Game already started")).toBeTruthy()
    })

    it("renders the message toast surface", () => {
      expect(screen.getByText("Message toasts")).toBeTruthy()
    })
  })

  describe("while claiming a name", () => {
    const onClaim = vi.fn<(name: string) => void>()

    beforeEach(() => {
      onClaim.mockReset()
      render(
        <LobbyClaimScreen
          names={["Alice", "Sam"]}
          error={null}
          inFlight={false}
          onClaim={onClaim}
        />
      )
      fireEvent.click(screen.getByRole("button", { name: "Claim name: Alice" }))
    })

    it("claims the selected name", () => {
      expect(onClaim).toHaveBeenCalledWith("Alice")
    })
  })

  describe("while a name claim is in flight", () => {
    beforeEach(() => {
      render(
        <LobbyClaimScreen
          names={["Alice"]}
          error={null}
          inFlight={true}
          onClaim={vi.fn()}
        />
      )
    })

    it("disables claim controls", () => {
      const claimButton = screen.getByRole("button", {
        name: "Claim name: Alice",
      }) as HTMLButtonElement

      expect(claimButton.disabled).toBe(true)
    })
  })
})
