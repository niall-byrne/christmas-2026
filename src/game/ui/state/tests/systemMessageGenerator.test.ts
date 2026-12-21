import { beforeEach, describe, expect, it } from "vitest"
import type { GameReadResponse } from "@/contracts/game/api/data/game"
import { generateGameSystemMessage } from "@/game/ui/state/systemMessageGenerator"

const TEST_FIXTURES = {
  gameId: "a1b2c3d4e5f6g7h8i9j0k1l2",
  teamId: "z9y8x7w6v5u4t3s2r1q0p9o8",
  playerId: "m1n2b3v4c5x6z7l8k9j0h1g2",
} as const

function snapshot(options?: {
  level?: GameReadResponse["game"]["currentLevel"]
  revision?: number
  teams?: GameReadResponse["teams"]
  players?: GameReadResponse["players"]
  ready?: Record<string, boolean>
  levels?: GameReadResponse["levels"]
}): GameReadResponse {
  const base = {
    teams: options?.teams ?? [],
    players: options?.players ?? [],
    lobby: { readinessByPlayerId: options?.ready ?? {} },
    levels: options?.levels ?? {},
  }
  const level = options?.level ?? 0
  if (level === 3) {
    return {
      ...base,
      game: {
        gameId: TEST_FIXTURES.gameId,
        name: "Game",
        currentLevel: 3,
        revision: options?.revision ?? 1,
        createdAt: "2026-12-12T00:00:00.000Z",
        recipients: ["Alex"],
        completion: {
          bonusCard: "Gold Crown",
          cards: [],
          teamStandings: [],
          bonusCardWinner: { teamIds: [] },
        },
      },
    }
  }
  return {
    ...base,
    game: {
      gameId: TEST_FIXTURES.gameId,
      name: "Game",
      currentLevel: level,
      revision: options?.revision ?? 1,
      createdAt: "2026-12-12T00:00:00.000Z",
      recipients: ["Alex"],
    },
  }
}

describe("generateGameSystemMessage", () => {
  describe("when the game starts", () => {
    let message: string | undefined
    beforeEach(() => {
      message = generateGameSystemMessage(
        snapshot({ level: 0 }),
        snapshot({ level: 1, revision: 2 })
      )?.text
    })
    it("announces the start", () =>
      expect(message).toBe("The game has started."))
  })

  describe("when the game completes", () => {
    let message: string | undefined
    beforeEach(() => {
      message = generateGameSystemMessage(
        snapshot({ level: 1 }),
        snapshot({ level: 3, revision: 3 })
      )?.text
    })
    it("announces completion", () =>
      expect(message).toBe("The game is complete."))
  })

  describe("when the game advances", () => {
    let message: string | undefined
    beforeEach(() => {
      message = generateGameSystemMessage(
        snapshot({ level: 1 }),
        snapshot({ level: 2, revision: 4 })
      )?.text
    })
    it("announces the stage", () =>
      expect(message).toBe("The game has advanced to stage 2."))
  })

  describe("when a team is created", () => {
    let message: string | undefined
    beforeEach(() => {
      const north = {
        teamId: TEST_FIXTURES.teamId,
        name: "North",
        color: "#991b1b",
        score: 0,
      }
      message = generateGameSystemMessage(
        snapshot(),
        snapshot({ teams: [north], revision: 2 })
      )?.text
    })
    it("announces team creation", () =>
      expect(message).toBe("Team North was created."))
  })

  describe("when a team is removed", () => {
    let message: string | undefined
    beforeEach(() => {
      const north = {
        teamId: TEST_FIXTURES.teamId,
        name: "North",
        color: "#991b1b",
        score: 0,
      }
      message = generateGameSystemMessage(
        snapshot({ teams: [north] }),
        snapshot({ revision: 2 })
      )?.text
    })
    it("announces team removal", () =>
      expect(message).toBe("Team North was removed."))
  })

  describe("when a name is claimed", () => {
    let message: string | undefined
    beforeEach(() => {
      const player = {
        playerId: TEST_FIXTURES.playerId,
        name: "Alex",
        teamId: null,
      }
      message = generateGameSystemMessage(
        snapshot(),
        snapshot({
          players: [player],
          ready: { [TEST_FIXTURES.playerId]: false },
          revision: 2,
        })
      )?.text
    })
    it("announces the claim", () =>
      expect(message).toBe("Alex claimed a name."))
  })

  describe("when a player becomes ready", () => {
    let message: string | undefined
    beforeEach(() => {
      const player = {
        playerId: TEST_FIXTURES.playerId,
        name: "Alex",
        teamId: null,
      }
      message = generateGameSystemMessage(
        snapshot({
          players: [player],
          ready: { [TEST_FIXTURES.playerId]: false },
        }),
        snapshot({
          players: [player],
          ready: { [TEST_FIXTURES.playerId]: true },
          revision: 3,
        })
      )?.text
    })
    it("announces readiness", () => expect(message).toBe("Alex is ready."))
  })

  describe("when a player joins a team", () => {
    let message: string | undefined
    beforeEach(() => {
      const teamA = {
        teamId: TEST_FIXTURES.teamId,
        name: "North",
        color: "#991b1b",
        score: 0,
      }
      const base = {
        playerId: TEST_FIXTURES.playerId,
        name: "Alex",
        teamId: null,
      }
      message = generateGameSystemMessage(
        snapshot({ teams: [teamA], players: [base] }),
        snapshot({
          teams: [teamA],
          players: [{ ...base, teamId: teamA.teamId }],
          revision: 2,
        })
      )?.text
    })
    it("announces the team join", () =>
      expect(message).toBe("Alex joined North."))
  })

  describe("when a player leaves a team", () => {
    let message: string | undefined
    beforeEach(() => {
      const teamA = {
        teamId: TEST_FIXTURES.teamId,
        name: "North",
        color: "#991b1b",
        score: 0,
      }
      const base = {
        playerId: TEST_FIXTURES.playerId,
        name: "Alex",
        teamId: null,
      }
      message = generateGameSystemMessage(
        snapshot({
          teams: [teamA],
          players: [{ ...base, teamId: teamA.teamId }],
        }),
        snapshot({ teams: [teamA], players: [base], revision: 2 })
      )?.text
    })
    it("announces the team leave", () =>
      expect(message).toBe("Alex left North."))
  })

  describe("when a player moves teams", () => {
    let message: string | undefined
    beforeEach(() => {
      const teamA = {
        teamId: TEST_FIXTURES.teamId,
        name: "North",
        color: "#991b1b",
        score: 0,
      }
      const teamB = {
        teamId: "team-b",
        name: "South",
        color: "#1e40af",
        score: 0,
      }
      const base = {
        playerId: TEST_FIXTURES.playerId,
        name: "Alex",
        teamId: null,
      }
      message = generateGameSystemMessage(
        snapshot({
          teams: [teamA, teamB],
          players: [{ ...base, teamId: teamA.teamId }],
        }),
        snapshot({
          teams: [teamA, teamB],
          players: [{ ...base, teamId: teamB.teamId }],
          revision: 2,
        })
      )?.text
    })
    it("announces the team move", () =>
      expect(message).toBe("Alex moved from North to South."))
  })

  describe("when a player leaves the game", () => {
    let message: string | undefined
    beforeEach(() => {
      const player = {
        playerId: TEST_FIXTURES.playerId,
        name: "Alex",
        teamId: null,
      }
      message = generateGameSystemMessage(
        snapshot({ level: 1, players: [player] }),
        snapshot({ level: 1, revision: 2 })
      )?.text
    })
    it("announces player removal", () =>
      expect(message).toBe("Alex left the game."))
  })

  describe("when a Level One round completes", () => {
    let message: string | undefined
    beforeEach(() => {
      const inProgress = {
        roundStatus: "level_in_progress" as const,
        roundStartedAt: null,
        roundEndsAt: null,
        completedAt: null,
        players: {},
        readinessByPlayerId: {},
        passedLyricsByTeamId: {},
        passedAnyByTeamId: {},
        completionBonusAwardedByTeamId: {},
      }
      const complete = {
        ...inProgress,
        roundStatus: "level_complete" as const,
        completedAt: "2026-12-12T19:02:00.000Z",
      }
      message = generateGameSystemMessage(
        snapshot({ level: 1, revision: 2, levels: { 1: inProgress } }),
        snapshot({ level: 1, revision: 3, levels: { 1: complete } })
      )?.text
    })
    it("announces round completion", () =>
      expect(message).toBe("The Level One round has ended."))
  })

  describe("when Level One points and bonuses are awarded", () => {
    let message: string | undefined
    beforeEach(() => {
      const previousTeam = {
        teamId: TEST_FIXTURES.teamId,
        name: "North",
        color: "#991b1b",
        score: 0,
      }
      const currentTeam = { ...previousTeam, score: 650 }
      const previousLevel = {
        roundStatus: "level_complete" as const,
        roundStartedAt: null,
        roundEndsAt: null,
        completedAt: null,
        players: {},
        passedLyricsByTeamId: { [TEST_FIXTURES.teamId]: [] },
        passedAnyByTeamId: { [TEST_FIXTURES.teamId]: false },
        readinessByPlayerId: {},
        completionBonusAwardedByTeamId: { [TEST_FIXTURES.teamId]: false },
      }
      const currentLevel = {
        ...previousLevel,
        passedLyricsByTeamId: { [TEST_FIXTURES.teamId]: [] },
        completionBonusAwardedByTeamId: { [TEST_FIXTURES.teamId]: true },
      }
      message = generateGameSystemMessage(
        snapshot({
          level: 1,
          teams: [previousTeam],
          levels: { 1: previousLevel },
        }),
        snapshot({
          level: 1,
          teams: [currentTeam],
          levels: { 1: currentLevel },
          revision: 2,
        })
      )?.text
    })
    it("announces points and the completion bonus", () =>
      expect(message).toBe(
        "Team North earned 150 Level One points. Team North received the 500-point Level One completion bonus. Its score is now 650."
      ))
  })

  describe("when a Level One lyric is passed", () => {
    let message: string | undefined
    beforeEach(() => {
      const team = {
        teamId: TEST_FIXTURES.teamId,
        name: "North",
        color: "#991b1b",
        score: 0,
      }
      const previousLevel = {
        roundStatus: "level_complete" as const,
        roundStartedAt: null,
        roundEndsAt: null,
        completedAt: null,
        players: {},
        passedLyricsByTeamId: { [TEST_FIXTURES.teamId]: [] },
        passedAnyByTeamId: { [TEST_FIXTURES.teamId]: false },
        readinessByPlayerId: {},
        completionBonusAwardedByTeamId: { [TEST_FIXTURES.teamId]: true },
      }
      const currentLevel = {
        ...previousLevel,
        passedLyricsByTeamId: { [TEST_FIXTURES.teamId]: ["Verse"] },
      }
      message = generateGameSystemMessage(
        snapshot({ level: 1, teams: [team], levels: { 1: previousLevel } }),
        snapshot({
          level: 1,
          teams: [team],
          levels: { 1: currentLevel },
          revision: 2,
        })
      )?.text
    })
    it("announces the passed lyric", () =>
      expect(message).toBe("A Level One lyric was passed on Team North."))
  })

  it("returns no message when snapshots contain no observable changes", () => {
    expect(
      generateGameSystemMessage(snapshot(), snapshot({ revision: 2 }))
    ).toBeNull()
  })
})
