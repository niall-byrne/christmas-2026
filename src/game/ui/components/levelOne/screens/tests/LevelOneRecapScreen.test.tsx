import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { GameReadResponse } from "@/contracts/game/api/data/game"
import type { LobbyIdentity } from "@/game/ui/state/hooks/lobby/useLobbyController"
import { LevelOneRecapScreen } from "@/game/ui/components/levelOne/screens/LevelOneRecapScreen"

describe("LevelOneRecapScreen", () => {
  afterEach(cleanup)

  const identity: LobbyIdentity = {
    playerId: "player-1",
    name: "Alex",
    teamId: "team-1",
  }

  const snapshot: GameReadResponse = {
    game: {
      gameId: "game-1",
      name: "Game",
      revision: 10,
      createdAt: "2026-12-12T12:00:00.000Z",
      currentLevel: 1,
      recipients: [],
    },
    teams: [{ teamId: "team-1", name: "North", color: "#991b1b", score: 650 }],
    players: [
      identity,
      { playerId: "player-2", name: "Sam", teamId: "team-1" },
    ],
    lobby: { readinessByPlayerId: {} },
    levels: {
      1: {
        roundStatus: "level_complete",
        roundStartedAt: "2026-12-12T12:00:00.000Z",
        roundEndsAt: "2026-12-12T12:02:00.000Z",
        completedAt: "2026-12-12T12:02:00.000Z",
        readinessByPlayerId: {
          "player-1": false,
          "player-2": false,
        },
        players: {
          "player-1": {
            activeLyric: null,
            passedQueue: [],
            answeredLyricIds: ["a", "b"],
          },
          "player-2": {
            activeLyric: null,
            passedQueue: [],
            answeredLyricIds: ["a"],
          },
        },
        passedLyricsByTeamId: { "team-1": [] },
        passedAnyByTeamId: { "team-1": false },
        completionBonusAwardedByTeamId: { "team-1": true },
      },
    },
  }

  describe("when the recap is displayed", () => {
    beforeEach(() => {
      render(
        <LevelOneRecapScreen
          snapshot={snapshot}
          identity={identity}
          inFlight={false}
          mutationError={null}
          onDone={vi.fn()}
        />
      )
    })

    it("shows team score", () => {
      expect(screen.getByText("650")).toBeTruthy()
    })

    it("shows no-pass and completion-bonus status", () => {
      expect(screen.getByText("Team passed no lyrics")).toBeTruthy()
      expect(screen.getByText("Completion bonus: +500 awarded")).toBeTruthy()
    })

    it("shows solved lyrics per player", () => {
      expect(screen.getByText("2 solved")).toBeTruthy()
      expect(screen.getByText("1 solved")).toBeTruthy()
    })
  })

  describe("while Done is in flight", () => {
    beforeEach(() => {
      render(
        <LevelOneRecapScreen
          snapshot={snapshot}
          identity={identity}
          inFlight
          mutationError={null}
          onDone={vi.fn()}
        />
      )
    })

    it("shows working copy and disables Done", () => {
      const button = screen.getByRole("button", { name: "Advancing…" })
      expect((button as HTMLButtonElement).disabled).toBe(true)
    })
  })

  describe("when a recap mutation fails", () => {
    beforeEach(() => {
      render(
        <LevelOneRecapScreen
          snapshot={snapshot}
          identity={identity}
          inFlight={false}
          mutationError="Cannot advance yet"
          onDone={vi.fn()}
        />
      )
    })

    it("renders the mutation error inline", () => {
      expect(screen.getByRole("alert").textContent).toContain(
        "Cannot advance yet"
      )
    })
  })

  describe("when Done is selected", () => {
    let onDone: () => void

    beforeEach(() => {
      onDone = vi.fn()
      render(
        <LevelOneRecapScreen
          snapshot={snapshot}
          identity={identity}
          inFlight={false}
          mutationError={null}
          onDone={onDone}
        />
      )
      fireEvent.click(screen.getByRole("button", { name: "Done" }))
    })

    it("calls the recap Done action", () => {
      expect(onDone).toHaveBeenCalledOnce()
    })
  })
})
