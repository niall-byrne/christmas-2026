import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import type { GameReadResponse } from "@/contracts/game/api/data/game"
import { BonusCardDeliveryPanel } from "@/game/ui/components/levelThree/screens/BonusCardDeliveryPanel"

describe("BonusCardDeliveryPanel", () => {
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
          bonusCard: "Golden Crown",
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

  afterEach(cleanup)

  it("shows the bonus card before winners are revealed", () => {
    render(
      <BonusCardDeliveryPanel
        snapshot={snapshot()}
        bonusCard="Golden Crown"
        revealed={false}
        onReveal={vi.fn()}
      />
    )

    expect(screen.getByText("Golden Crown")).toBeTruthy()
    expect(
      screen.getByRole("button", { name: "Reveal winning teams" })
    ).toBeTruthy()
  })

  it("reveals both tied winner rosters and excludes unassigned players", () => {
    const onReveal = vi.fn()
    const { rerender, container } = render(
      <BonusCardDeliveryPanel
        snapshot={snapshot()}
        bonusCard="Golden Crown"
        revealed={false}
        onReveal={onReveal}
      />
    )

    fireEvent.click(
      screen.getByRole("button", { name: "Reveal winning teams" })
    )
    expect(onReveal).toHaveBeenCalledOnce()

    rerender(
      <BonusCardDeliveryPanel
        snapshot={snapshot()}
        bonusCard="Golden Crown"
        revealed
        onReveal={onReveal}
      />
    )
    expect(screen.getByText("Tied winning teams")).toBeTruthy()
    expect(screen.getByText("North")).toBeTruthy()
    expect(screen.getByText("South")).toBeTruthy()
    expect(screen.getByText("Alex")).toBeTruthy()
    expect(screen.getByText("Sam")).toBeTruthy()
    expect(screen.queryByText("Unassigned")).toBeNull()
    expect(
      container.querySelectorAll(
        'img[src="/images/Asset-Level3-Trophy-Scaled.png"]'
      )
    ).toHaveLength(2)
  })
})
