import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { GameReadResponse } from "@/contracts/game/api/data/game"
import {
  LevelTwoDogStatus,
  LevelTwoOrnamentKind,
  LevelTwoTreeMode,
} from "@/contracts/game/api/data/levelTwo"
import type { LobbyIdentity } from "@/game/ui/state/hooks/lobby/useLobbyController"
import { LevelTwoRecapScreen } from "@/game/ui/components/levelTwo/screens/LevelTwoRecapScreen"

describe("LevelTwoRecapScreen", () => {
  const TEST_FIXTURES = {
    identity: {
      playerId: "player-1",
      name: "Alice",
      teamId: "team-1",
    } as LobbyIdentity,
  }

  function snapshot(): GameReadResponse {
    return {
      game: {
        gameId: "game-1",
        name: "Test Game",
        revision: 1,
        createdAt: "2026-01-01T00:00:00.000Z",
        currentLevel: 2,
        recipients: ["Alice", "Sam"],
      },
      teams: [{ teamId: "team-1", name: "North", color: "#991b1b", score: 12 }],
      players: [
        { playerId: "player-1", name: "Alice", teamId: "team-1" },
        { playerId: "player-2", name: "Sam", teamId: "team-1" },
      ],
      lobby: { readinessByPlayerId: {} },
      levels: {
        2: {
          roundStatus: "level_complete",
          roundStartedAt: "2026-01-01T00:00:00.000Z",
          roundEndsAt: "2026-01-01T00:02:00.000Z",
          completedAt: "2026-01-01T00:02:00.000Z",
          readinessByPlayerId: {},
          teamsById: {
            "team-1": {
              planterPlayerId: "player-1",
              decoratorPlayerId: "player-2",
              levelTwoPoints: 7,
              remainingExpensiveOrnaments: 2,
              lastDropAt: null,
              tree: {
                positionX: 20,
                mode: LevelTwoTreeMode.IDLE,
                plantReadyAt: null,
                stationarySince: null,
                tackledUntil: null,
                lastMovedAt: null,
                lastUpdatedAt: null,
              },
              dog: {
                status: LevelTwoDogStatus.HIDDEN,
                positionX: 100,
                spawnedAt: null,
                lastUpdatedAt: null,
              },
              hungOrnaments: [
                {
                  id: "ornament-1",
                  kind: LevelTwoOrnamentKind.STANDARD,
                  offsetX: 10,
                  offsetY: 10,
                  points: 1,
                  hungAt: "2026-01-01T00:01:00.000Z",
                },
              ],
              activeDrops: [],
            },
          },
        },
      },
    }
  }

  afterEach(cleanup)

  describe("when role results are available", () => {
    const onDone = vi.fn<() => void>()

    beforeEach(() => {
      onDone.mockReset()
      render(
        <LevelTwoRecapScreen
          snapshot={snapshot()}
          identity={TEST_FIXTURES.identity}
          inFlight={false}
          mutationError={null}
          onDone={onDone}
        />
      )
    })

    it("shows team score and role assignments", () => {
      expect(screen.getByText("12")).toBeTruthy()
      expect(screen.getByText("Level Two points: 7")).toBeTruthy()
      expect(screen.getByText("Hung ornaments: 1")).toBeTruthy()
      expect(screen.getByText("Planter")).toBeTruthy()
      expect(screen.getByText("Decorator")).toBeTruthy()
    })
  })

  describe("when recap advancement is requested", () => {
    const onDone = vi.fn<() => void>()

    beforeEach(() => {
      onDone.mockReset()
      render(
        <LevelTwoRecapScreen
          snapshot={snapshot()}
          identity={TEST_FIXTURES.identity}
          inFlight={false}
          mutationError={null}
          onDone={onDone}
        />
      )
      fireEvent.click(
        screen.getByRole("button", { name: "Continue to Final Scores" })
      )
    })

    it("continues to level three", () => {
      expect(onDone).toHaveBeenCalledOnce()
    })
  })

  describe("when a player has no assigned role", () => {
    beforeEach(() => {
      const gameSnapshot = snapshot()
      gameSnapshot.players.push({
        playerId: "player-3",
        name: "Jo",
        teamId: "team-1",
      })
      render(
        <LevelTwoRecapScreen
          snapshot={gameSnapshot}
          identity={TEST_FIXTURES.identity}
          inFlight={false}
          mutationError={null}
          onDone={vi.fn()}
        />
      )
    })

    it("renders the no-role label", () => {
      expect(screen.getByText("No role")).toBeTruthy()
    })
  })

  describe("when recap advancement is in flight", () => {
    beforeEach(() => {
      render(
        <LevelTwoRecapScreen
          snapshot={snapshot()}
          identity={TEST_FIXTURES.identity}
          inFlight={true}
          mutationError="Could not advance."
          onDone={vi.fn()}
        />
      )
    })

    it("disables advancement and shows the mutation error", () => {
      const advanceButton = screen.getByRole("button", {
        name: "Advancing...",
      }) as HTMLButtonElement

      expect(advanceButton.disabled).toBe(true)
      expect(screen.getByRole("alert").textContent).toBe("Could not advance.")
    })
  })
})
