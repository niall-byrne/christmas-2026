import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { gameClientState } from "@/game/ui/state/clientState"
import {
  GAME_COMPLETE_LEVEL,
  GAME_LOBBY_LEVEL,
  type GameReadResponse,
} from "@/contracts/game/api/data/game"

describe("game client state", () => {
  const TEST_FIXTURES = {
    gameIds: {
      first: "a1b2c3d4e5f6g7h8i9j0k1l2",
      second: "b1c2d3e4f5g6h7i8j9k0l1m2",
    },
    createdAt: "2026-11-14T00:00:00.000Z",
  } as const

  function activeSnapshot(
    gameId: string = TEST_FIXTURES.gameIds.first,
    revision = 1,
    name = `Game revision ${revision}`
  ): GameReadResponse {
    return {
      game: {
        gameId,
        name,
        currentLevel: GAME_LOBBY_LEVEL,
        revision,
        createdAt: TEST_FIXTURES.createdAt,
        recipients: [],
      },
      teams: [],
      players: [],
      lobby: { readinessByPlayerId: {} },
      levels: {},
    }
  }

  beforeEach(() => {
    gameClientState.clearSnapshot(TEST_FIXTURES.gameIds.first)
    gameClientState.clearSnapshot(TEST_FIXTURES.gameIds.second)
  })

  afterEach(() => {
    gameClientState.clearSnapshot(TEST_FIXTURES.gameIds.first)
    gameClientState.clearSnapshot(TEST_FIXTURES.gameIds.second)
  })

  describe("when no snapshot is stored for a game", () => {
    let incoming: GameReadResponse
    let applyResult: ReturnType<typeof gameClientState.applySnapshot>

    beforeEach(() => {
      incoming = activeSnapshot()
      applyResult = gameClientState.applySnapshot(incoming)
    })

    it("returns applied for the first valid complete snapshot", () => {
      expect(applyResult).toBe("applied")
    })

    it("stores the first valid complete snapshot", () => {
      expect(gameClientState.getSnapshot(TEST_FIXTURES.gameIds.first)).toEqual(
        incoming
      )
    })
  })

  describe("when a newer snapshot is applied", () => {
    let newer: GameReadResponse

    beforeEach(() => {
      gameClientState.applySnapshot({
        ...activeSnapshot(),
        teams: [
          {
            teamId: "a9b8c7d6e5f4g3h2i1j0k9l8",
            name: "Old team",
            color: "#aabbcc",
            score: 1,
          },
        ],
      })
      newer = activeSnapshot(TEST_FIXTURES.gameIds.first, 2, "Current game")
      gameClientState.applySnapshot(newer)
    })

    it("replaces the entire stored snapshot", () => {
      expect(gameClientState.getSnapshot(TEST_FIXTURES.gameIds.first)).toEqual(
        newer
      )
    })
  })

  describe("when invalid and stale snapshots are applied", () => {
    let accepted: GameReadResponse

    beforeEach(() => {
      accepted = activeSnapshot(TEST_FIXTURES.gameIds.first, 4, "Newest")
      gameClientState.applySnapshot(accepted)
    })

    it("returns invalid for an invalid snapshot", () => {
      expect(gameClientState.applySnapshot({ invalid: true })).toBe("invalid")
    })

    it("ignores a lower revision without changing visible state", () => {
      expect(
        gameClientState.applySnapshot(
          activeSnapshot(TEST_FIXTURES.gameIds.first, 3, "Old")
        )
      ).toBe("stale")
      expect(gameClientState.getSnapshot(TEST_FIXTURES.gameIds.first)).toEqual(
        accepted
      )
    })

    it("ignores a different payload at the same revision", () => {
      expect(
        gameClientState.applySnapshot(
          activeSnapshot(TEST_FIXTURES.gameIds.first, 4, "Equal")
        )
      ).toBe("stale")
      expect(gameClientState.getSnapshot(TEST_FIXTURES.gameIds.first)).toEqual(
        accepted
      )
    })
  })

  describe("when snapshots are received from fetches and live events", () => {
    let liveEventSnapshot: GameReadResponse

    beforeEach(() => {
      liveEventSnapshot = activeSnapshot(
        TEST_FIXTURES.gameIds.first,
        3,
        "Live event"
      )
      const delayedFetchSnapshot = activeSnapshot(
        TEST_FIXTURES.gameIds.first,
        2,
        "Delayed fetch"
      )

      gameClientState.applySnapshot(liveEventSnapshot)
      gameClientState.applySnapshot(delayedFetchSnapshot)
    })

    it("retains the snapshot with the highest revision", () => {
      expect(gameClientState.getSnapshot(TEST_FIXTURES.gameIds.first)).toEqual(
        liveEventSnapshot
      )
    })
  })

  describe("when state is stored for multiple games", () => {
    let firstGame: GameReadResponse
    let secondGame: GameReadResponse

    beforeEach(() => {
      firstGame = activeSnapshot(TEST_FIXTURES.gameIds.first, 8)
      secondGame = activeSnapshot(TEST_FIXTURES.gameIds.second, 2)
      gameClientState.applySnapshot(firstGame)
      gameClientState.applySnapshot(secondGame)
    })

    it("compares revisions independently for each game ID", () => {
      expect(gameClientState.getSnapshot(TEST_FIXTURES.gameIds.first)).toEqual(
        firstGame
      )
      expect(gameClientState.getSnapshot(TEST_FIXTURES.gameIds.second)).toEqual(
        secondGame
      )
    })
  })

  describe("when an invalid snapshot arrives", () => {
    let accepted: GameReadResponse

    beforeEach(() => {
      accepted = activeSnapshot(TEST_FIXTURES.gameIds.first, 2, "Valid")
      gameClientState.applySnapshot(accepted)
      gameClientState.applySnapshot({
        ...activeSnapshot(TEST_FIXTURES.gameIds.first, 3),
        game: {
          ...activeSnapshot(TEST_FIXTURES.gameIds.first, 3).game,
          revision: -1,
        },
      })
    })

    it("retains the last accepted complete snapshot", () => {
      expect(gameClientState.getSnapshot(TEST_FIXTURES.gameIds.first)).toEqual(
        accepted
      )
    })
  })

  describe("when a delayed active snapshot arrives after completion", () => {
    let completed: GameReadResponse

    beforeEach(() => {
      const active = activeSnapshot(TEST_FIXTURES.gameIds.first, 5, "Completed")
      completed = {
        ...active,
        game: {
          ...active.game,
          currentLevel: GAME_COMPLETE_LEVEL,
          completion: {
            bonusCard: "Secret bonus",
            cards: [{ recipient: "Alice", identifier: "Secret card" }],
            teamStandings: [],
            bonusCardWinner: { teamIds: [] },
          },
        },
        levels: {
          1: {
            roundStatus: "level_complete",
            roundStartedAt: "2026-12-12T21:00:00.000Z",
            roundEndsAt: "2026-12-12T21:02:00.000Z",
            completedAt: "2026-12-12T21:02:00.000Z",
            readinessByPlayerId: {},
            players: {},
            passedLyricsByTeamId: {},
            passedAnyByTeamId: {},
            completionBonusAwardedByTeamId: {},
          },
          2: {
            roundStatus: "level_complete",
            roundStartedAt: "2026-12-13T21:00:00.000Z",
            roundEndsAt: "2026-12-13T21:02:00.000Z",
            completedAt: "2026-12-13T21:02:00.000Z",
            readinessByPlayerId: {},
            teamsById: {},
          },
        },
      }
      gameClientState.applySnapshot(completed)
      gameClientState.applySnapshot(
        activeSnapshot(TEST_FIXTURES.gameIds.first, 4, "Delayed active")
      )
    })

    it("retains the completed snapshot", () => {
      expect(gameClientState.getSnapshot(TEST_FIXTURES.gameIds.first)).toEqual(
        completed
      )
    })
  })

  describe("when one game's state is cleared", () => {
    let secondGame: GameReadResponse

    beforeEach(() => {
      const firstGame = activeSnapshot(TEST_FIXTURES.gameIds.first)
      secondGame = activeSnapshot(TEST_FIXTURES.gameIds.second)
      gameClientState.applySnapshot(firstGame)
      gameClientState.applySnapshot(secondGame)
      gameClientState.clearSnapshot(TEST_FIXTURES.gameIds.first)
    })

    it("preserves snapshots for other games", () => {
      expect(
        gameClientState.getSnapshot(TEST_FIXTURES.gameIds.first)
      ).toBeNull()
      expect(gameClientState.getSnapshot(TEST_FIXTURES.gameIds.second)).toEqual(
        secondGame
      )
    })
  })

  describe("when a subscribed listener receives a newer snapshot", () => {
    let listener: () => void
    let unsubscribe: () => void

    beforeEach(() => {
      gameClientState.applySnapshot(activeSnapshot())
      listener = vi.fn()
      unsubscribe = gameClientState.subscribe(
        TEST_FIXTURES.gameIds.first,
        listener
      )
    })

    afterEach(() => {
      unsubscribe()
    })

    it("notifies the listener when a newer snapshot is applied", () => {
      gameClientState.applySnapshot(
        activeSnapshot(TEST_FIXTURES.gameIds.first, 2)
      )

      expect(listener).toHaveBeenCalledOnce()
    })
  })

  describe("when a subscribed listener receives a stale snapshot", () => {
    let listener: () => void
    let unsubscribe: () => void

    beforeEach(() => {
      gameClientState.applySnapshot(activeSnapshot())
      listener = vi.fn()
      unsubscribe = gameClientState.subscribe(
        TEST_FIXTURES.gameIds.first,
        listener
      )
    })

    afterEach(() => {
      unsubscribe()
    })

    it("does not notify the listener when the stale snapshot is ignored", () => {
      gameClientState.applySnapshot(
        activeSnapshot(TEST_FIXTURES.gameIds.first, 1, "Stale")
      )

      expect(listener).not.toHaveBeenCalled()
    })
  })

  describe("when a subscribed game's snapshot is cleared", () => {
    let listener: () => void
    let unsubscribe: () => void

    beforeEach(() => {
      gameClientState.applySnapshot(activeSnapshot())
      listener = vi.fn()
      unsubscribe = gameClientState.subscribe(
        TEST_FIXTURES.gameIds.first,
        listener
      )
    })

    afterEach(() => {
      unsubscribe()
    })

    it("notifies the listener when the game's snapshot is cleared", () => {
      gameClientState.clearSnapshot(TEST_FIXTURES.gameIds.first)

      expect(listener).toHaveBeenCalledOnce()
      expect(
        gameClientState.getSnapshot(TEST_FIXTURES.gameIds.first)
      ).toBeNull()
    })
  })

  describe("when a listener unsubscribes", () => {
    let listener: () => void
    let unsubscribe: () => void

    beforeEach(() => {
      gameClientState.applySnapshot(activeSnapshot())
      listener = vi.fn()
      unsubscribe = gameClientState.subscribe(
        TEST_FIXTURES.gameIds.first,
        listener
      )
      unsubscribe()
    })

    it("does not notify the listener on later snapshot changes", () => {
      gameClientState.applySnapshot(
        activeSnapshot(TEST_FIXTURES.gameIds.first, 2)
      )

      expect(listener).not.toHaveBeenCalled()
    })
  })
})
