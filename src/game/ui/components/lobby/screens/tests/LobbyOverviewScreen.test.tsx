import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { GameReadResponse } from "@/contracts/game/api/data/game"
import { LobbyOverviewScreen } from "@/game/ui/components/lobby/screens/LobbyOverviewScreen"

vi.mock("@/game/ui/components/common/GameMessagingPanel", () => ({
  GameMessagingPanel: () => <div data-testid="messaging" />,
}))

describe("LobbyOverviewScreen", () => {
  const TEST_FIXTURES = {
    gameId: "a1b2c3d4e5f6g7h8i9j0k1l2",
    teamId: "z9y8x7w6v5u4t3s2r1q0p9o8",
    playerId: "m1n2b3v4c5x6z7l8k9j0h1g2",
  } as const

  function snapshot(options?: {
    unassigned?: boolean
    teamCount?: number
  }): GameReadResponse {
    const teams = Array.from(
      { length: options?.teamCount ?? 1 },
      (_, index) => ({
        teamId: index === 0 ? TEST_FIXTURES.teamId : `team-${index}`,
        name: index === 0 ? "North" : `Team ${index}`,
        color: "#991b1b",
        score: 0,
      })
    )
    return {
      game: {
        gameId: TEST_FIXTURES.gameId,
        name: "Lobby",
        currentLevel: 0,
        revision: 3,
        createdAt: "2026-12-12T00:00:00.000Z",
        recipients: ["Alex", "Sam"],
      },
      players: [
        {
          playerId: TEST_FIXTURES.playerId,
          name: "Alex",
          teamId: options?.unassigned ? null : TEST_FIXTURES.teamId,
        },
        {
          playerId: "player-2",
          name: "Sam",
          teamId: options?.unassigned ? null : TEST_FIXTURES.teamId,
        },
      ],
      lobby: {
        readinessByPlayerId: {
          [TEST_FIXTURES.playerId]: true,
          "player-2": false,
        },
      },
      levels: {},
      teams,
    }
  }

  function renderOverview(options?: {
    snapshot?: GameReadResponse
    identity?: { playerId: string; name: string; teamId: string | null } | null
    availableNames?: string[]
    mutationError?: string | null
  }) {
    const onCreateTeam = vi.fn()
    const onSelectTeam = vi.fn()
    const onSelectPlayer = vi.fn()
    const onJoinTeam = vi.fn()
    const onClaim = vi.fn()
    render(
      <LobbyOverviewScreen
        gameId={TEST_FIXTURES.gameId}
        snapshot={options?.snapshot ?? snapshot()}
        identity={
          options?.identity === undefined
            ? {
                playerId: TEST_FIXTURES.playerId,
                name: "Alex",
                teamId: TEST_FIXTURES.teamId,
              }
            : options.identity
        }
        availableNames={options?.availableNames ?? []}
        canClaimName={true}
        mutationError={options?.mutationError ?? null}
        inFlight={false}
        countdown={null}
        countdownAnnouncement=""
        onCreateTeam={onCreateTeam}
        onSelectTeam={onSelectTeam}
        onSelectPlayer={onSelectPlayer}
        onJoinTeam={onJoinTeam}
        onClaim={onClaim}
      />
    )
    return {
      onCreateTeam,
      onSelectTeam,
      onSelectPlayer,
      onJoinTeam,
      onClaim,
    }
  }

  afterEach(cleanup)

  describe("when a mutation error is displayed", () => {
    beforeEach(() => {
      renderOverview({ mutationError: "Team is full." })
    })

    it("shows the mutation error", () => {
      expect(screen.getByRole("alert").textContent).toBe("Team is full.")
    })
  })

  describe("when create-team is requested", () => {
    let actions: ReturnType<typeof renderOverview>

    beforeEach(() => {
      actions = renderOverview()
      fireEvent.click(screen.getByRole("button", { name: /Create team/ }))
    })

    it("calls the create-team action", () => {
      expect(actions.onCreateTeam).toHaveBeenCalledOnce()
    })
  })

  describe("when the team limit is reached", () => {
    beforeEach(() => {
      renderOverview({ snapshot: snapshot({ teamCount: 6 }) })
    })

    it("hides the create-team action", () => {
      expect(screen.queryByRole("button", { name: /Create team/ })).toBeNull()
    })
  })

  describe("when unassigned players remain", () => {
    beforeEach(() => {
      renderOverview({ snapshot: snapshot({ unassigned: true }) })
    })

    it("shows the unassigned player", () => {
      expect(screen.getByText("Sam")).toBeTruthy()
    })
  })

  it("shows the no-unassigned message when every player has a team", () => {
    renderOverview()
    expect(screen.getByText("All players are assigned.")).toBeTruthy()
  })

  it("lists recipients who have not claimed a player identity", () => {
    const unclaimedSnapshot = snapshot()
    unclaimedSnapshot.players = unclaimedSnapshot.players.filter(
      ({ name }) => name !== "Sam"
    )
    renderOverview({ snapshot: unclaimedSnapshot })

    expect(screen.getByText("Sam")).toBeTruthy()
    expect(screen.getByText("Unclaimed")).toBeTruthy()
  })

  it("allows available names to be claimed only for an unauthorized identity", () => {
    const actions = renderOverview({ identity: null, availableNames: ["Sam"] })

    fireEvent.click(screen.getByRole("button", { name: "Claim name: Sam" }))
    expect(actions.onClaim).toHaveBeenCalledWith("Sam")
  })

  describe("when a local identity is present", () => {
    beforeEach(() => {
      renderOverview()
    })

    it("renders the local identity control", () => {
      expect(
        screen.getAllByRole("button", { name: /Alex/ }).length
      ).toBeGreaterThan(0)
    })
  })

  describe("when a team is selected", () => {
    let actions: ReturnType<typeof renderOverview>

    beforeEach(() => {
      actions = renderOverview()
      fireEvent.click(screen.getByRole("button", { name: /North/ }))
    })

    it("calls the team-selection action", () => {
      expect(actions.onSelectTeam).toHaveBeenCalledWith(TEST_FIXTURES.teamId)
    })
  })

  describe("when a player is selected", () => {
    let actions: ReturnType<typeof renderOverview>

    beforeEach(() => {
      actions = renderOverview()
      fireEvent.click(screen.getAllByRole("button", { name: /Alex/ })[0]!)
    })

    it("calls the player-selection action", () => {
      expect(actions.onSelectPlayer).toHaveBeenCalledWith(
        TEST_FIXTURES.playerId
      )
    })
  })
})
