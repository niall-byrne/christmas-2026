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
      levels: {},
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
})
