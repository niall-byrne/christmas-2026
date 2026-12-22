import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { GameReadResponse } from "@/contracts/game/api/data/game"
import { TeamScoresPanel } from "@/game/ui/components/levelThree/screens/TeamScoresPanel"

vi.mock("@/game/ui/sound/gameSoundEventGenerator", () => ({
  gameSoundEvents: { finalScoresRevealed: vi.fn() },
}))

import { gameSoundEvents } from "@/game/ui/sound/gameSoundEventGenerator"

describe("TeamScoresPanel", () => {
  const TEST_FIXTURES = {
    northTeamId: "a9b8c7d6e5f4g3h2i1j0k9l8",
    southTeamId: "b9c8d7e6f5g4h3i2j1k0l9m8",
  } as const

  function snapshot(): GameReadResponse {
    return {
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
          playerId: "c9d8e7f6g5h4i3j2k1l0m9n8",
          name: "Alex",
          teamId: TEST_FIXTURES.northTeamId,
        },
        {
          playerId: "d2c3d4e5f6g7h8i9j0k1l2m3",
          name: "Sam",
          teamId: TEST_FIXTURES.southTeamId,
        },
        {
          playerId: "e2f3g4h5i6j7k8l9m0n1o2",
          name: "Unassigned",
          teamId: null,
        },
      ],
      lobby: { readinessByPlayerId: {} },
      levels: {},
      game: {
        gameId: "a1b2c3d4e5f6g7h8i9j0k1l2",
        name: "Game",
        revision: 3,
        createdAt: "2026-12-12T18:00:00.000Z",
        recipients: [],
        currentLevel: 3,
        completion: {
          bonusCard: "Crown",
          cards: [],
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
  }

  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  describe("when final scores are hidden", () => {
    beforeEach(() => {
      render(<TeamScoresPanel snapshot={snapshot()} />)
    })

    it("does not show team names", () => {
      expect(screen.queryByText("North")).toBeNull()
    })

    it("offers a reveal action", () => {
      expect(
        screen.getByRole("button", { name: "Reveal final team scores" })
      ).toBeTruthy()
    })
  })

  describe("when final scores are revealed", () => {
    let container: HTMLElement

    beforeEach(() => {
      const rendered = render(<TeamScoresPanel snapshot={snapshot()} />)
      container = rendered.container
      fireEvent.click(
        screen.getByRole("button", { name: "Reveal final team scores" })
      )
    })

    it("renders ranked tied teams in server order with assigned rosters", () => {
      const panel = screen
        .getByRole("heading", { name: "Final Team Scores", level: 2 })
        .closest("section")
      expect(panel).not.toBeNull()
      expect(
        within(panel as HTMLElement)
          .getAllByRole("heading", { level: 3 })
          .map((heading) => heading.textContent)
      ).toEqual(["North", "South"])
      expect(screen.getByText("Alex")).toBeTruthy()
      expect(screen.getByText("Sam")).toBeTruthy()
      expect(screen.queryByText("Unassigned")).toBeNull()
    })

    it("plays the reveal celebration sound", () => {
      expect(gameSoundEvents.finalScoresRevealed).toHaveBeenCalledWith(
        "a1b2c3d4e5f6g7h8i9j0k1l2"
      )
    })

    it("renders tie labels and trophy winners explicitly", () => {
      expect(screen.getAllByText("Winner · Rank 1 · 12 points")).toHaveLength(2)
      expect(
        container.querySelectorAll(
          'img[src="/images/Asset-Level3-Trophy-Scaled.png"]'
        )
      ).toHaveLength(2)
    })
  })
})
