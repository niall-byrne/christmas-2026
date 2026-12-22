import { cleanup, render, screen, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { GameReadResponse } from "@/contracts/game/api/data/game"
import type { LobbyIdentity } from "@/game/ui/state/hooks/lobby/useLobbyController"
import {
  LevelTwoDogStatus,
  LevelTwoTreeMode,
} from "@/contracts/game/api/data/levelTwo"
import { LevelTwoInstructionsScreen } from "@/game/ui/components/levelTwo/screens/LevelTwoInstructionsScreen"
import { levelTwoCopy } from "@/game/ui/strings/levelTwo"

describe("LevelTwoInstructionsScreen", () => {
  const TEST_FIXTURES = {
    identity: {
      playerId: "alice",
      name: "Alice",
      teamId: "team-a",
    } as LobbyIdentity,
  } as const

  function makeSnapshot(): GameReadResponse {
    return {
      game: {
        gameId: "game-1",
        name: "Test Game",
        revision: 1,
        createdAt: "2026-01-01T00:00:00.000Z",
        currentLevel: 2,
        recipients: [],
      },
      teams: [{ teamId: "team-a", name: "Team A", color: "red", score: 0 }],
      players: [
        { playerId: "alice", name: "Alice", teamId: "team-a" },
        { playerId: "bob", name: "Bob", teamId: "team-a" },
      ],
      lobby: { readinessByPlayerId: { alice: false, bob: false } },
      levels: {
        2: {
          roundStatus: "level_instructions",
          roundStartedAt: null,
          roundEndsAt: null,
          completedAt: null,
          readinessByPlayerId: { alice: false, bob: false },
          teamsById: {
            "team-a": {
              planterPlayerId: "alice",
              decoratorPlayerId: null,
              levelTwoPoints: 0,
              remainingExpensiveOrnaments: 4,
              lastDropAt: null,
              tree: {
                positionX: 0,
                mode: LevelTwoTreeMode.IDLE,
                plantReadyAt: null,
                stationarySince: null,
                tackledUntil: null,
                lastMovedAt: null,
                lastUpdatedAt: null,
              },
              dog: {
                status: LevelTwoDogStatus.HIDDEN,
                positionX: 0,
                spawnedAt: null,
                lastUpdatedAt: null,
              },
              hungOrnaments: [],
              activeDrops: [],
            },
          },
        },
      },
    }
  }

  function renderScreen(snapshot: GameReadResponse) {
    render(
      <LevelTwoInstructionsScreen
        snapshot={snapshot}
        identity={TEST_FIXTURES.identity}
        levelTwo={snapshot.levels[2]}
        ready={false}
        inFlight={false}
        mutationError={null}
        serverOffsetMs={0}
        onReady={vi.fn()}
        onWait={vi.fn()}
        onSelectRole={vi.fn()}
        onDeselectRole={vi.fn()}
      />
    )
  }

  beforeEach(() => {
    vi.stubGlobal(
      "Image",
      class {
        onload: (() => void) | null = null
        onerror: (() => void) | null = null
        set src(_value: string) {
          queueMicrotask(() => this.onload?.())
        }
      }
    )
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  describe("when instructions are displayed", () => {
    beforeEach(() => {
      renderScreen(makeSnapshot())
    })

    it("uses the stable decoration title", () => {
      expect(
        screen.getByRole("heading", { name: "Christmas Tree Decoration" })
      ).toBeTruthy()
    })

    it("keeps the instruction area compact", () => {
      expect(
        screen.getByRole("region", {
          name: "Christmas Tree Decoration instructions",
        }).style.maxHeight
      ).toBe("28dvh")
    })
  })

  describe("when the player owns one role and the team is incomplete", () => {
    beforeEach(async () => {
      renderScreen(makeSnapshot())
      await waitFor(() => {
        expect(screen.queryByText("Loading game images...")).toBeNull()
      })
    })

    it("shows role ownership", () => {
      expect(screen.getByText("Selected by You")).toBeTruthy()
    })

    it("shows Level 2 in the header", () => {
      expect(screen.getByRole("heading", { name: "Level 2" })).toBeTruthy()
    })

    it("introduces Bentley and the two-minute decorating goal", () => {
      expect(screen.getByText(levelTwoCopy.instructionsIntro)).toBeTruthy()
      expect(screen.getByText(levelTwoCopy.instructionsGoal)).toBeTruthy()
    })

    it("explains the Planter and Decorator responsibilities", () => {
      expect(screen.getByText(levelTwoCopy.instructionsPlanter)).toBeTruthy()
      expect(screen.getByText(levelTwoCopy.instructionsDecorator)).toBeTruthy()
    })

    it("explains why Ready is unavailable", () => {
      expect(screen.getByText("Choose both roles")).toBeTruthy()
    })
  })

  describe("when the Level Two countdown is active", () => {
    it("shows a red I'm not ready button", () => {
      const snapshot = makeSnapshot()
      const levelTwo = snapshot.levels[2]
      if (!levelTwo) throw new Error("Missing Level Two snapshot")
      levelTwo.roundStatus = "level_countdown"
      levelTwo.roundStartedAt = "2026-01-01T00:00:00.000Z"
      levelTwo.roundEndsAt = "2026-01-01T00:00:15.000Z"
      levelTwo.teamsById["team-a"].decoratorPlayerId = "bob"

      renderScreen(snapshot)

      expect(screen.getByText("Christmas Tree Decoration")).toBeTruthy()
      const button = screen.getByRole("button", { name: "I'm not ready!" })
      expect(button.className).toContain("bg-red-50")
    })
  })

  describe("when another participating team has no roles", () => {
    beforeEach(async () => {
      const snapshot = makeSnapshot()
      snapshot.teams.push({
        teamId: "team-b",
        name: "Team B",
        color: "blue",
        score: 0,
      })
      snapshot.players.push({
        playerId: "charlie",
        name: "Charlie",
        teamId: "team-b",
      })
      const levelTwo = snapshot.levels[2]
      if (!levelTwo) throw new Error("Missing Level Two snapshot")
      levelTwo.teamsById["team-b"] = {
        ...levelTwo.teamsById["team-a"],
        planterPlayerId: null,
        decoratorPlayerId: null,
      }
      renderScreen(snapshot)
      await waitFor(() => {
        expect(screen.queryByText("Loading game images...")).toBeNull()
      })
    })

    it("disables Ready until every team is complete", () => {
      expect(screen.getByText("Choose both roles")).toBeTruthy()
    })
  })

  describe("when assets are still loading", () => {
    beforeEach(() => {
      vi.stubGlobal(
        "Image",
        class {
          onload: (() => void) | null = null
          onerror: (() => void) | null = null
          set src(_value: string) {}
        }
      )
      renderScreen(makeSnapshot())
    })

    it("shows loading and disables Ready", () => {
      expect(
        screen.getAllByText("Loading game images...").length
      ).toBeGreaterThan(0)
      const buttons = screen.getAllByRole("button")
      const readyButton = buttons.find((button) =>
        button.textContent?.includes("Loading game images")
      )
      expect(readyButton?.getAttribute("disabled")).not.toBeNull()
    })
  })

  describe("when an asset fails to load", () => {
    beforeEach(async () => {
      vi.stubGlobal(
        "Image",
        class {
          onload: (() => void) | null = null
          onerror: (() => void) | null = null
          set src(_value: string) {
            queueMicrotask(() => this.onerror?.())
          }
        }
      )
      renderScreen(makeSnapshot())
      await screen.findByText("Some game images could not be loaded.")
    })

    it("shows an asset error terminal state", () => {
      expect(
        screen.getByText("Some game images could not be loaded.")
      ).toBeTruthy()
    })
  })
})
