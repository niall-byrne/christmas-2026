import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { GameReadResponse } from "@/contracts/game/api/data/game"
import { GameOverScreen } from "@/game/ui/components/levelThree/screens/GameOverScreen"

const cardRevealedMock = vi.hoisted(() => vi.fn())
const bonusCardDeliveredMock = vi.hoisted(() => vi.fn())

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
vi.mock("@/game/ui/components/common/GameMessagingPanel", () => ({
  GameMessagingPanel: () => <div data-testid="messaging" />,
}))
vi.mock("@/game/ui/sound/gameSoundEventGenerator", () => ({
  gameSoundEvents: {
    cardRevealed: cardRevealedMock,
    bonusCardDelivered: bonusCardDeliveredMock,
  },
}))

describe("GameOverScreen integration", () => {
  const TEST_FIXTURES = {
    gameId: "game-123",
    northTeamId: "team-north",
    southTeamId: "team-south",
    alexId: "player-alex",
    samId: "player-sam",
  } as const

  let snapshot: GameReadResponse

  beforeEach(() => {
    snapshot = {
      teams: [
        {
          teamId: TEST_FIXTURES.northTeamId,
          name: "North",
          color: "#991b1b",
          score: 12,
        },
        {
          teamId: TEST_FIXTURES.southTeamId,
          name: "South",
          color: "#1e3a8a",
          score: 12,
        },
      ],
      players: [
        {
          playerId: TEST_FIXTURES.alexId,
          name: "Alex",
          teamId: TEST_FIXTURES.northTeamId,
        },
        {
          playerId: TEST_FIXTURES.samId,
          name: "Sam",
          teamId: TEST_FIXTURES.southTeamId,
        },
        { playerId: "player-unassigned", name: "Unassigned", teamId: null },
      ],
      lobby: { readinessByPlayerId: {} },
      levels: {
        1: {
          roundStatus: "level_complete",
          roundStartedAt: "2026-12-12T19:00:00.000Z",
          roundEndsAt: "2026-12-12T19:02:00.000Z",
          completedAt: "2026-12-12T19:02:00.000Z",
          readinessByPlayerId: {},
          players: {},
          passedLyricsByTeamId: {},
          passedAnyByTeamId: {},
          completionBonusAwardedByTeamId: {},
        },
        2: {
          roundStatus: "level_complete",
          roundStartedAt: "2026-12-12T20:00:00.000Z",
          roundEndsAt: "2026-12-12T20:02:00.000Z",
          completedAt: "2026-12-12T20:02:00.000Z",
          readinessByPlayerId: {},
          teamsById: {},
        },
      },
      game: {
        gameId: TEST_FIXTURES.gameId,
        name: "Christmas Game",
        revision: 8,
        createdAt: "2026-12-12T18:00:00.000Z",
        currentLevel: 3,
        recipients: ["Alex", "Sam"],
        completion: {
          bonusCard: "Golden Crown",
          cards: [
            { recipient: "Alex", identifier: "A bright star" },
            { recipient: "Sam", identifier: "A snowy hill" },
          ],
          teamStandings: [
            {
              teamId: TEST_FIXTURES.northTeamId,
              name: "North",
              color: "#991b1b",
              score: 12,
              rank: 1,
              isWinner: true,
            },
            {
              teamId: TEST_FIXTURES.southTeamId,
              name: "South",
              color: "#1e3a8a",
              score: 12,
              rank: 1,
              isWinner: true,
            },
          ],
          bonusCardWinner: {
            teamIds: [TEST_FIXTURES.northTeamId, TEST_FIXTURES.southTeamId],
          },
        },
      },
    }
  })

  afterEach(() => {
    cleanup()
    cardRevealedMock.mockReset()
    bonusCardDeliveredMock.mockReset()
  })

  describe("when rendering the shell and tabs", () => {
    it("shows Game Over in the upper-left shell title", () => {
      render(
        <GameOverScreen
          gameId={TEST_FIXTURES.gameId}
          snapshot={snapshot}
          hasPlayerIdentity
        />
      )

      expect(
        screen.getByRole("heading", { name: "Game Over", level: 1 })
      ).toBeTruthy()
    })

    it("renders the three tabs in their expected order", () => {
      render(
        <GameOverScreen
          gameId={TEST_FIXTURES.gameId}
          snapshot={snapshot}
          hasPlayerIdentity
        />
      )

      const tabs = screen.getAllByRole("tab")
      expect(tabs.map((tab) => tab.textContent)).toEqual([
        "Team Scores",
        "Card Delivery",
        "Bonus Card Delivery",
      ])
    })

    it("supports arrow and Home tab keyboard navigation", () => {
      render(
        <GameOverScreen
          gameId={TEST_FIXTURES.gameId}
          snapshot={snapshot}
          hasPlayerIdentity
        />
      )

      const teamScoresTab = screen.getByRole("tab", { name: "Team Scores" })
      teamScoresTab.focus()
      fireEvent.keyDown(teamScoresTab, { key: "ArrowRight" })
      expect(
        screen
          .getByRole("tab", { name: "Card Delivery" })
          .getAttribute("aria-selected")
      ).toBe("true")

      fireEvent.keyDown(screen.getByRole("tab", { name: "Card Delivery" }), {
        key: "End",
      })
      expect(
        screen
          .getByRole("tab", { name: "Bonus Card Delivery" })
          .getAttribute("aria-selected")
      ).toBe("true")

      fireEvent.keyDown(
        screen.getByRole("tab", { name: "Bonus Card Delivery" }),
        { key: "Home" }
      )
      expect(teamScoresTab.getAttribute("aria-selected")).toBe("true")
    })
  })

  describe("when rendering team standings", () => {
    it("renders tied standings in server order and excludes unassigned players", () => {
      render(
        <GameOverScreen
          gameId={TEST_FIXTURES.gameId}
          snapshot={snapshot}
          hasPlayerIdentity
        />
      )

      const section = screen
        .getByRole("heading", { name: "Final Team Scores", level: 2 })
        .closest("section")
      expect(section).not.toBeNull()
      expect(
        within(section as HTMLElement)
          .getAllByRole("heading", { level: 3 })
          .map((heading) => heading.textContent)
      ).toEqual(["North", "South"])
      expect(screen.getByText("North")).toBeTruthy()
      expect(screen.getByText("South")).toBeTruthy()
      expect(screen.getByText("Alex")).toBeTruthy()
      expect(screen.getByText("Sam")).toBeTruthy()
      expect(screen.queryByText("Unassigned")).toBeNull()
    })
  })

  describe("when rendering card delivery", () => {
    it("starts every card on the hint face", () => {
      render(
        <GameOverScreen
          gameId={TEST_FIXTURES.gameId}
          snapshot={snapshot}
          hasPlayerIdentity
        />
      )

      fireEvent.click(screen.getByRole("tab", { name: "Card Delivery" }))
      expect(
        screen.getByRole("button", {
          name: "Reveal recipient for hint: A bright star",
        })
      ).toBeTruthy()
      expect(
        screen.getByRole("button", {
          name: "Reveal recipient for hint: A snowy hill",
        })
      ).toBeTruthy()
    })

    it("flips a card and publishes a local reveal sound", () => {
      render(
        <GameOverScreen
          gameId={TEST_FIXTURES.gameId}
          snapshot={snapshot}
          hasPlayerIdentity
        />
      )
      fireEvent.click(screen.getByRole("tab", { name: "Card Delivery" }))

      fireEvent.click(
        screen.getByRole("button", {
          name: "Reveal recipient for hint: A bright star",
        })
      )

      expect(
        screen.getByRole("button", { name: "Hide recipient for Alex" })
      ).toBeTruthy()
      expect(cardRevealedMock).toHaveBeenCalledWith(TEST_FIXTURES.gameId)
      expect(screen.getByRole("status").textContent).toBe(
        "Recipient revealed: Alex"
      )
    })

    it("reveals and hides every card", () => {
      render(
        <GameOverScreen
          gameId={TEST_FIXTURES.gameId}
          snapshot={snapshot}
          hasPlayerIdentity
        />
      )
      fireEvent.click(screen.getByRole("tab", { name: "Card Delivery" }))

      fireEvent.click(screen.getByRole("button", { name: "Reveal All" }))
      expect(
        screen.getByRole("button", { name: "Hide recipient for Alex" })
      ).toBeTruthy()
      expect(
        screen.getByRole("button", { name: "Hide recipient for Sam" })
      ).toBeTruthy()
      expect(cardRevealedMock).toHaveBeenCalledWith(TEST_FIXTURES.gameId)

      fireEvent.click(screen.getByRole("button", { name: "Hide All" }))
      expect(
        screen.getByRole("button", {
          name: "Reveal recipient for hint: A bright star",
        })
      ).toBeTruthy()
    })
  })

  describe("when rendering bonus card delivery", () => {
    it("shows tied bonus winners and excludes unassigned players", () => {
      render(
        <GameOverScreen
          gameId={TEST_FIXTURES.gameId}
          snapshot={snapshot}
          hasPlayerIdentity
        />
      )
      fireEvent.click(screen.getByRole("tab", { name: "Bonus Card Delivery" }))

      fireEvent.click(
        screen.getByRole("button", { name: "Reveal winning teams" })
      )

      expect(screen.getByText("Tied winning teams")).toBeTruthy()
      expect(screen.getAllByText("North").length).toBeGreaterThan(0)
      expect(screen.getAllByText("South").length).toBeGreaterThan(0)
      expect(screen.getAllByText("Alex").length).toBeGreaterThan(0)
      expect(screen.getAllByText("Sam").length).toBeGreaterThan(0)
      expect(screen.queryByText("Unassigned")).toBeNull()
      expect(bonusCardDeliveredMock).toHaveBeenCalledWith(TEST_FIXTURES.gameId)
      expect(screen.getByRole("status").textContent).toBe(
        "Bonus card winners revealed"
      )
    })
  })

  describe("when reveal state lifecycle changes", () => {
    it("retains reveal state across snapshot updates", () => {
      const { rerender } = render(
        <GameOverScreen
          gameId={TEST_FIXTURES.gameId}
          snapshot={snapshot}
          hasPlayerIdentity
        />
      )
      fireEvent.click(screen.getByRole("tab", { name: "Card Delivery" }))
      fireEvent.click(
        screen.getByRole("button", {
          name: "Reveal recipient for hint: A bright star",
        })
      )

      const updatedSnapshot: GameReadResponse = {
        ...snapshot,
        game: { ...snapshot.game, revision: 9 },
      } as GameReadResponse

      rerender(
        <GameOverScreen
          gameId={TEST_FIXTURES.gameId}
          snapshot={updatedSnapshot}
          hasPlayerIdentity
        />
      )

      expect(
        screen.getByRole("button", { name: "Hide recipient for Alex" })
      ).toBeTruthy()
    })

    it("resets reveal state after remount", () => {
      const { unmount } = render(
        <GameOverScreen
          gameId={TEST_FIXTURES.gameId}
          snapshot={snapshot}
          hasPlayerIdentity
        />
      )
      fireEvent.click(screen.getByRole("tab", { name: "Card Delivery" }))
      fireEvent.click(
        screen.getByRole("button", {
          name: "Reveal recipient for hint: A bright star",
        })
      )
      unmount()

      render(
        <GameOverScreen
          gameId={TEST_FIXTURES.gameId}
          snapshot={snapshot}
          hasPlayerIdentity
        />
      )
      fireEvent.click(screen.getByRole("tab", { name: "Card Delivery" }))

      expect(
        screen.getByRole("button", {
          name: "Reveal recipient for hint: A bright star",
        })
      ).toBeTruthy()
    })
  })

  describe("when persistent chat is rendered", () => {
    it("keeps chat messaging available", () => {
      render(
        <GameOverScreen
          gameId={TEST_FIXTURES.gameId}
          snapshot={snapshot}
          hasPlayerIdentity
        />
      )

      expect(screen.getByTestId("messaging")).toBeTruthy()
    })
  })
})
