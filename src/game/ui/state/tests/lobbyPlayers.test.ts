import { describe, expect, it } from "vitest"
import { getLobbyDisplayPlayers } from "@/game/ui/state/lobbyPlayers"
import {
  GAME_LOBBY_LEVEL,
  type GameReadResponse,
} from "@/contracts/game/api/data/game"

describe("getLobbyDisplayPlayers", () => {
  const TEST_FIXTURES = {
    gameId: "a1b2c3d4e5f6g7h8i9j0k1l2",
    createdAt: "2026-12-12T00:00:00.000Z",
    teamId: "z9y8x7w6v5u4t3s2r1q0p9o8",
  } as const

  function snapshot(): GameReadResponse {
    return {
      game: {
        gameId: TEST_FIXTURES.gameId,
        name: "Lobby",
        currentLevel: GAME_LOBBY_LEVEL,
        revision: 3,
        createdAt: TEST_FIXTURES.createdAt,
        recipients: ["Alex", "Sam"],
      },
      players: [
        {
          playerId: "m1n2b3v4c5x6z7l8k9j0h1g2",
          name: "Alex",
          teamId: TEST_FIXTURES.teamId,
        },
        { playerId: "t1u2v3w4x5y6z7a8b9c0d1e2", name: "Sam", teamId: null },
      ],
      lobby: {
        readinessByPlayerId: {
          m1n2b3v4c5x6z7l8k9j0h1g2: true,
          t1u2v3w4x5y6z7a8b9c0d1e2: false,
        },
      },
      levels: {},
      teams: [],
    }
  }

  it("adds each player's readiness to their lobby display state", () => {
    expect(getLobbyDisplayPlayers(snapshot())).toEqual([
      {
        playerId: "m1n2b3v4c5x6z7l8k9j0h1g2",
        name: "Alex",
        teamId: TEST_FIXTURES.teamId,
        ready: true,
        claimed: true,
      },
      {
        playerId: "t1u2v3w4x5y6z7a8b9c0d1e2",
        name: "Sam",
        teamId: null,
        ready: false,
        claimed: true,
      },
    ])
  })

  it("adds unclaimed recipients to the display list", () => {
    const emptySnapshot = snapshot()
    emptySnapshot.players = []

    expect(getLobbyDisplayPlayers(emptySnapshot)).toEqual([
      {
        playerId: "unclaimed:Alex",
        name: "Alex",
        teamId: null,
        ready: false,
        claimed: false,
      },
      {
        playerId: "unclaimed:Sam",
        name: "Sam",
        teamId: null,
        ready: false,
        claimed: false,
      },
    ])
  })
})
