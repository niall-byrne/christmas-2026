import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { LobbyTeamCard } from "@/game/ui/components/lobby/components/LobbyTeamCard"

describe("LobbyTeamCard", () => {
  const TEST_FIXTURES = {
    team: { teamId: "team-1", name: "North", color: "#991b1b", score: 0 },
    localPlayer: {
      playerId: "player-1",
      name: "Alex",
      teamId: "team-1",
      ready: true,
    },
  } as const

  afterEach(cleanup)

  describe("when the team heading is selected", () => {
    let onOpen: () => void

    beforeEach(() => {
      onOpen = vi.fn<() => void>()
      render(
        <LobbyTeamCard
          team={TEST_FIXTURES.team}
          players={[TEST_FIXTURES.localPlayer]}
          localPlayerId={TEST_FIXTURES.localPlayer.playerId}
          joinDisabled={false}
          onOpen={onOpen}
          onPlayer={vi.fn()}
          onJoin={vi.fn()}
        />
      )
      fireEvent.click(screen.getByRole("button", { name: /North/ }))
    })

    it("opens the selected team", () => {
      expect(onOpen).toHaveBeenCalledOnce()
    })
  })

  describe("when the join-team action is selected", () => {
    let onJoin: () => void

    beforeEach(() => {
      onJoin = vi.fn<() => void>()
      render(
        <LobbyTeamCard
          team={TEST_FIXTURES.team}
          players={[TEST_FIXTURES.localPlayer]}
          localPlayerId={TEST_FIXTURES.localPlayer.playerId}
          joinDisabled={false}
          onOpen={vi.fn()}
          onPlayer={vi.fn()}
          onJoin={onJoin}
        />
      )
      fireEvent.click(screen.getByRole("button", { name: /Join team/ }))
    })

    it("joins the selected team", () => {
      expect(onJoin).toHaveBeenCalledOnce()
    })
  })

  describe("when the local player is already on a team", () => {
    beforeEach(() => {
      render(
        <LobbyTeamCard
          team={TEST_FIXTURES.team}
          players={[TEST_FIXTURES.localPlayer]}
          localPlayerId={TEST_FIXTURES.localPlayer.playerId}
          localTeamId="team-1"
          joinDisabled={false}
          onOpen={vi.fn()}
          onPlayer={vi.fn()}
          onJoin={vi.fn()}
        />
      )
    })

    it("hides the join-team button", () => {
      expect(screen.queryByRole("button", { name: /Join team/ })).toBeNull()
    })
  })

  describe("when a player is selected", () => {
    let onPlayer: (id: string) => void

    beforeEach(() => {
      onPlayer = vi.fn<(id: string) => void>()
      render(
        <LobbyTeamCard
          team={TEST_FIXTURES.team}
          players={[TEST_FIXTURES.localPlayer]}
          localPlayerId={TEST_FIXTURES.localPlayer.playerId}
          joinDisabled={false}
          onOpen={vi.fn()}
          onPlayer={onPlayer}
          onJoin={vi.fn()}
        />
      )
      fireEvent.click(screen.getByRole("button", { name: /Alex/ }))
    })

    it("opens the selected player's details", () => {
      expect(onPlayer).toHaveBeenCalledWith("player-1")
    })
  })
})
