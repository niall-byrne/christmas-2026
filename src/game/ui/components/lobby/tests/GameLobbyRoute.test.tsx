import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { GameLobbyRoute } from "@/game/ui/components/lobby/GameLobbyRoute"

const navigationMocks = vi.hoisted(() => ({
  useParams: vi.fn(),
  useSearchParams: vi.fn(),
}))

vi.mock("next/navigation", () => navigationMocks)
vi.mock("@/game/ui/components/lobby/LobbyExperience", () => ({
  LobbyExperience: ({
    gameId,
    initialPassword,
  }: {
    gameId: string
    initialPassword: string | null
  }) => (
    <div
      data-testid="experience"
      data-game-id={gameId}
      data-password={initialPassword ?? ""}
    />
  ),
}))

describe("GameLobbyRoute", () => {
  afterEach(cleanup)

  describe("with a valid game route", () => {
    beforeEach(() => {
      navigationMocks.useParams.mockReturnValue({
        gameId: "a1b2c3d4e5f6g7h8i9j0k1l2",
      })
      navigationMocks.useSearchParams.mockReturnValue(
        new URLSearchParams("password=rudolph")
      )
      render(<GameLobbyRoute />)
    })

    it("passes the route game ID", () => {
      expect(
        screen.getByTestId("experience").getAttribute("data-game-id")
      ).toBe("a1b2c3d4e5f6g7h8i9j0k1l2")
    })

    it("passes the route password", () => {
      expect(
        screen.getByTestId("experience").getAttribute("data-password")
      ).toBe("rudolph")
    })
  })

  describe("with no game ID", () => {
    beforeEach(() => {
      navigationMocks.useParams.mockReturnValue({ gameId: undefined })
      navigationMocks.useSearchParams.mockReturnValue(new URLSearchParams())
      render(<GameLobbyRoute />)
    })

    it("renders no lobby experience", () => {
      expect(screen.queryByTestId("experience")).toBeNull()
    })
  })

  describe("with an array game ID", () => {
    beforeEach(() => {
      navigationMocks.useParams.mockReturnValue({
        gameId: ["game-one", "game-two"],
      })
      navigationMocks.useSearchParams.mockReturnValue(new URLSearchParams())
      render(<GameLobbyRoute />)
    })

    it("uses the first segment", () => {
      expect(
        screen.getByTestId("experience").getAttribute("data-game-id")
      ).toBe("game-one")
    })
  })
})
