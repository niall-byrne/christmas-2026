import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { gameMessageState } from "@/game/ui/state/gameMessageState"
import type { GameMessageSentEvent } from "@/schemas/game/redis/gameStateEvent"
import { gameSoundEvents } from "@/game/ui/sound/gameSoundEventGenerator"

describe("GameMessageState", () => {
  const TEST_FIXTURES = {
    gameId: "a1b2c3d4e5f6g7h8i9j0k1l2",
    otherGameId: "b2c3d4e5f6g7h8i9j0k1l2a1",
  } as const

  function createMessage(id: string): GameMessageSentEvent["data"] {
    return {
      id,
      gameId: TEST_FIXTURES.gameId,
      sender: {
        id: "c3d4e5f6g7h8i9j0k1l2a1b2",
        name: "Alice",
        teamId: null,
        teamName: null,
        teamColor: null,
      },
      text: "Hello",
      sentAt: "2026-11-14T12:00:00.000Z",
    }
  }

  afterEach(() => {
    gameMessageState.clear(TEST_FIXTURES.gameId)
    gameMessageState.clear(TEST_FIXTURES.otherGameId)
    vi.restoreAllMocks()
  })

  describe("when a new message arrives", () => {
    const newMessage = createMessage("123e4567-e89b-12d3-a456-426614174004")

    beforeEach(() => {
      vi.spyOn(gameSoundEvents, "messageReceived")
      gameMessageState.addMessage(TEST_FIXTURES.gameId, newMessage)
      gameMessageState.addMessage(TEST_FIXTURES.gameId, newMessage)
    })

    it("requests one sound event for the accepted message", () => {
      expect(gameSoundEvents.messageReceived).toHaveBeenCalledOnce()
      expect(gameSoundEvents.messageReceived).toHaveBeenCalledWith(
        TEST_FIXTURES.gameId
      )
    })
  })

  describe("when an event with an existing ID arrives again", () => {
    const firstMessage = createMessage("123e4567-e89b-12d3-a456-426614174000")

    beforeEach(() => {
      gameMessageState.addMessage(TEST_FIXTURES.gameId, firstMessage)
      gameMessageState.addMessage(TEST_FIXTURES.gameId, {
        ...firstMessage,
        text: "Duplicate",
      })
    })

    it("keeps a single copy of the original event", () => {
      expect(gameMessageState.getSnapshot(TEST_FIXTURES.gameId)).toEqual([
        firstMessage,
      ])
    })
  })

  describe("when a fourth toast arrives", () => {
    const messages = [
      createMessage("123e4567-e89b-12d3-a456-426614174000"),
      createMessage("123e4567-e89b-12d3-a456-426614174001"),
      createMessage("123e4567-e89b-12d3-a456-426614174002"),
      createMessage("123e4567-e89b-12d3-a456-426614174003"),
    ]

    beforeEach(() => {
      for (const message of messages) {
        gameMessageState.addMessage(TEST_FIXTURES.gameId, message)
      }
    })

    it("removes the oldest toast and keeps the newest three", () => {
      expect(gameMessageState.getSnapshot(TEST_FIXTURES.gameId)).toEqual(
        messages.slice(1)
      )
    })
  })

  describe("when a toast is dismissed", () => {
    const firstMessage = createMessage("123e4567-e89b-12d3-a456-426614174000")
    const secondMessage = createMessage("123e4567-e89b-12d3-a456-426614174001")

    beforeEach(() => {
      gameMessageState.addMessage(TEST_FIXTURES.gameId, firstMessage)
      gameMessageState.addMessage(TEST_FIXTURES.gameId, secondMessage)
      gameMessageState.dismiss(TEST_FIXTURES.gameId, firstMessage.id)
    })

    it("removes only the selected toast", () => {
      expect(gameMessageState.getSnapshot(TEST_FIXTURES.gameId)).toEqual([
        secondMessage,
      ])
    })
  })

  describe("when messages arrive for different games", () => {
    const message = createMessage("123e4567-e89b-12d3-a456-426614174000")

    beforeEach(() => {
      gameMessageState.addMessage(TEST_FIXTURES.gameId, message)
      gameMessageState.addMessage(TEST_FIXTURES.otherGameId, {
        ...message,
        gameId: TEST_FIXTURES.otherGameId,
      })
    })

    it("keeps each game's toast state separate", () => {
      expect(gameMessageState.getSnapshot(TEST_FIXTURES.gameId)).toEqual([
        message,
      ])
      expect(
        gameMessageState.getSnapshot(TEST_FIXTURES.otherGameId)
      ).toHaveLength(1)
    })
  })
})
