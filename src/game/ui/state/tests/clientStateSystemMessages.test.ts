import { afterEach, beforeEach, describe, expect, it } from "vitest"
import {
  type ActiveGameLevel,
  GAME_LOBBY_LEVEL,
  type GameReadResponse,
} from "@/contracts/game/api/data/game"
import { gameClientState } from "@/game/ui/state/clientState"
import type { GameSoundEvent } from "@/game/ui/sound/gameSoundEventChannel"
import { subscribeToGameSoundEvents } from "@/game/ui/sound/gameSoundListener"
import { gameMessageState } from "@/game/ui/state/gameMessageState"

describe("game client state system messages", () => {
  const TEST_FIXTURES = {
    gameId: "a1b2c3d4e5f6g7h8i9j0k1l2",
    createdAt: "2026-11-14T00:00:00.000Z",
  } as const

  let events: GameSoundEvent[]
  let unsubscribe: () => void

  function snapshot(
    revision: number,
    level: ActiveGameLevel = GAME_LOBBY_LEVEL
  ): GameReadResponse {
    return {
      game: {
        gameId: TEST_FIXTURES.gameId,
        name: "Game",
        currentLevel: level,
        revision,
        createdAt: TEST_FIXTURES.createdAt,
        recipients: [],
      },
      teams: [],
      players: [],
      lobby: { readinessByPlayerId: {} },
      levels:
        level === GAME_LOBBY_LEVEL
          ? {}
          : {
              1: {
                roundStatus: "level_instructions",
                roundStartedAt: null,
                roundEndsAt: null,
                players: {},
                readinessByPlayerId: {},
                passedLyricsByTeamId: {},
                passedAnyByTeamId: {},
                completedAt: null,
                completionBonusAwardedByTeamId: {},
              },
            },
    }
  }

  const initialSnapshot = snapshot(1)
  const startedSnapshot = snapshot(2, 1)

  beforeEach(() => {
    gameClientState.clearSnapshot(TEST_FIXTURES.gameId)
    gameMessageState.clear(TEST_FIXTURES.gameId)
    events = []
    unsubscribe = subscribeToGameSoundEvents((event) => events.push(event))
  })

  afterEach(() => {
    unsubscribe()
    gameClientState.clearSnapshot(TEST_FIXTURES.gameId)
    gameMessageState.clear(TEST_FIXTURES.gameId)
  })

  it("does not produce system messages or sounds for the initial snapshot", () => {
    gameClientState.applySnapshot(initialSnapshot)

    expect(gameMessageState.getSnapshot(TEST_FIXTURES.gameId)).toEqual([])
    expect(events).toEqual([])
  })

  describe("when an accepted snapshot starts the game", () => {
    beforeEach(() => {
      gameClientState.applySnapshot(initialSnapshot)
      gameClientState.applySnapshot(startedSnapshot)
    })

    it("adds a shared system message and emits the message-received sound", () => {
      expect(gameMessageState.getSnapshot(TEST_FIXTURES.gameId)).toEqual([
        {
          kind: "system",
          id: "system:2",
          gameId: TEST_FIXTURES.gameId,
          text: "The game has started.",
        },
      ])
      expect(events).toEqual([
        { type: "message-received", gameId: TEST_FIXTURES.gameId },
      ])
    })
  })

  it("does not duplicate a system message for a stale snapshot", () => {
    gameClientState.applySnapshot(initialSnapshot)
    gameClientState.applySnapshot(startedSnapshot)
    gameClientState.applySnapshot(initialSnapshot)

    expect(gameMessageState.getSnapshot(TEST_FIXTURES.gameId)).toHaveLength(1)
    expect(events).toEqual([
      { type: "message-received", gameId: TEST_FIXTURES.gameId },
    ])
  })
  describe("when Level One state changes", () => {
    const round = {
      roundStatus: "level_in_progress" as const,
      roundStartedAt: "2026-12-12T19:00:00.000Z",
      roundEndsAt: "2026-12-12T19:02:00.000Z",
      completedAt: null,
      players: {},
      readinessByPlayerId: {},
      passedLyricsByTeamId: {},
      passedAnyByTeamId: {},
      completionBonusAwardedByTeamId: {},
    }
    const teamId = "b9c8d7e6f5g4h3i2j1k0l9m8"

    it("emits round-started when instructions become active", () => {
      gameClientState.applySnapshot({
        ...snapshot(3, 1),
        levels: {
          1: {
            ...round,
            roundStatus: "level_instructions",
            roundStartedAt: null,
            roundEndsAt: null,
            completedAt: null,
          },
        },
      })
      gameClientState.applySnapshot({
        ...snapshot(4, 1),
        levels: { 1: round },
      })

      expect(events).toContainEqual({
        type: "round-started",
        gameId: TEST_FIXTURES.gameId,
      })
    })

    it("announces round completion exactly once", () => {
      gameClientState.applySnapshot({
        ...snapshot(3, 1),
        levels: { 1: round },
      })
      gameClientState.applySnapshot({
        ...snapshot(4, 1),
        levels: {
          1: {
            ...round,
            roundStatus: "level_complete",
            completedAt: "2026-12-12T19:02:00.000Z",
          },
        },
      })

      expect(gameMessageState.getSnapshot(TEST_FIXTURES.gameId)[0]?.text).toBe(
        "The Level One round has ended."
      )
      expect(events).toContainEqual({
        type: "round-ended",
        gameId: TEST_FIXTURES.gameId,
      })
    })

    it("announces a score award with the committed total", () => {
      const teams = [{ teamId, name: "Holly", color: "#112233", score: 10 }]
      gameClientState.applySnapshot({
        ...snapshot(3, 1),
        teams: [{ ...teams[0]!, score: 0 }],
        levels: {
          1: {
            ...round,
            passedLyricsByTeamId: { [teamId]: [] },
            passedAnyByTeamId: { [teamId]: false },
            completionBonusAwardedByTeamId: { [teamId]: false },
          },
        },
      })
      gameClientState.applySnapshot({
        ...snapshot(4, 1),
        teams,
        levels: {
          1: {
            ...round,
            passedLyricsByTeamId: { [teamId]: [] },
            passedAnyByTeamId: { [teamId]: false },
            completionBonusAwardedByTeamId: { [teamId]: false },
          },
        },
      })

      expect(gameMessageState.getSnapshot(TEST_FIXTURES.gameId)[0]?.text).toBe(
        "Team Holly earned 10 Level One points. Its score is now 10."
      )
    })

    it("announces both the final answer and completion bonus", () => {
      const teams = [{ teamId, name: "Holly", color: "#112233", score: 650 }]
      gameClientState.applySnapshot({
        ...snapshot(3, 1),
        teams: [{ ...teams[0]!, score: 0 }],
        levels: {
          1: {
            ...round,
            passedLyricsByTeamId: { [teamId]: [] },
            passedAnyByTeamId: { [teamId]: false },
            completionBonusAwardedByTeamId: { [teamId]: false },
          },
        },
      })
      gameClientState.applySnapshot({
        ...snapshot(4, 1),
        teams,
        levels: {
          1: {
            ...round,
            passedLyricsByTeamId: { [teamId]: [] },
            passedAnyByTeamId: { [teamId]: false },
            completionBonusAwardedByTeamId: { [teamId]: true },
          },
        },
      })

      expect(gameMessageState.getSnapshot(TEST_FIXTURES.gameId)[0]?.text).toBe(
        "Team Holly earned 150 Level One points. Team Holly received the 500-point Level One completion bonus. Its score is now 650."
      )
      expect(events).toContainEqual({
        type: "bonus",
        gameId: TEST_FIXTURES.gameId,
      })
    })

    it("announces a pass from persisted Level One state", () => {
      const teams = [{ teamId, name: "Holly", color: "#112233", score: 0 }]
      gameClientState.applySnapshot({
        ...snapshot(3, 1),
        teams,
        levels: {
          1: {
            ...round,
            passedLyricsByTeamId: { [teamId]: [] },
            passedAnyByTeamId: { [teamId]: false },
            completionBonusAwardedByTeamId: { [teamId]: false },
          },
        },
      })
      gameClientState.applySnapshot({
        ...snapshot(4, 1),
        teams,
        levels: {
          1: {
            ...round,
            passedLyricsByTeamId: { [teamId]: ["carol_01"] },
            passedAnyByTeamId: { [teamId]: true },
            completionBonusAwardedByTeamId: { [teamId]: false },
          },
        },
      })

      expect(gameMessageState.getSnapshot(TEST_FIXTURES.gameId)[0]?.text).toBe(
        "A Level One lyric was passed on Team Holly."
      )
      expect(events).toContainEqual({
        type: "passed",
        gameId: TEST_FIXTURES.gameId,
      })
    })
  })
})
