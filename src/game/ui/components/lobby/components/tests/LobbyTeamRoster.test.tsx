import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { LobbyTeamRoster } from "@/game/ui/components/lobby/components/LobbyTeamRoster"

describe("LobbyTeamRoster", () => {
  const TEST_FIXTURES = {
    team: { teamId: "team-1", name: "North", color: "#991b1b", score: 0 },
    localPlayer: {
      playerId: "player-1",
      name: "Alex",
      teamId: "team-1",
      ready: true,
    },
    otherPlayer: {
      playerId: "player-2",
      name: "Sam",
      teamId: "team-1",
      ready: false,
    },
  } as const

  afterEach(cleanup)

  describe("when a player on a team roster is selected", () => {
    let onPlayer: (id: string) => void

    beforeEach(() => {
      onPlayer = vi.fn<(id: string) => void>()
      render(
        <LobbyTeamRoster
          team={TEST_FIXTURES.team}
          players={[TEST_FIXTURES.localPlayer, TEST_FIXTURES.otherPlayer]}
          identity={{ playerId: TEST_FIXTURES.localPlayer.playerId }}
          onBack={vi.fn()}
          onPlayer={onPlayer}
          onLeave={vi.fn()}
        />
      )
      fireEvent.click(screen.getByRole("button", { name: /Sam/ }))
    })

    it("opens details for the selected player", () => {
      expect(onPlayer).toHaveBeenCalledWith(TEST_FIXTURES.otherPlayer.playerId)
    })
  })

  describe("when the viewer is not a member of the roster", () => {
    beforeEach(() => {
      render(
        <LobbyTeamRoster
          team={TEST_FIXTURES.team}
          players={[TEST_FIXTURES.otherPlayer]}
          identity={{ playerId: TEST_FIXTURES.localPlayer.playerId }}
          onBack={vi.fn()}
          onPlayer={vi.fn()}
          onLeave={vi.fn()}
        />
      )
    })

    it("does not show the leave-team control", () => {
      expect(screen.queryByRole("button", { name: "Leave team" })).toBeNull()
    })
  })
})
