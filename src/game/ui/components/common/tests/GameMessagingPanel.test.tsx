import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { GameMessagingPanel } from "@/game/ui/components/common/GameMessagingPanel"

vi.mock("@/game/ui/components/messages/GameMessageComposer", () => ({
  GameMessageComposer: ({ gameId }: { gameId: string }) => (
    <div data-testid="composer">{gameId}</div>
  ),
}))
vi.mock("@/game/ui/components/messages/GameMessageToastStack", () => ({
  GameMessageToastStack: () => <div data-testid="toast-stack" />,
}))

describe("GameMessagingPanel", () => {
  afterEach(cleanup)

  describe("when player identity is unavailable", () => {
    let container: HTMLElement

    beforeEach(() => {
      const result = render(
        <GameMessagingPanel gameId="game-123" hasPlayerIdentity={false} />
      )
      container = result.container
    })

    it("renders no messaging surface", () => {
      expect(container.firstChild).toBeNull()
    })
  })

  describe("when player identity is available", () => {
    beforeEach(() => {
      render(<GameMessagingPanel gameId="game-123" hasPlayerIdentity />)
    })

    it("renders the composer and toast stack", () => {
      expect(screen.getByTestId("composer").textContent).toBe("game-123")
      expect(screen.getByTestId("toast-stack")).toBeTruthy()
    })
  })
})
