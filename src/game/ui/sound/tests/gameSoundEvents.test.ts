import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { GameSoundEvent } from "@/game/ui/sound/gameSoundEventChannel"
import { gameSoundEvents } from "@/game/ui/sound/gameSoundEventGenerator"
import { subscribeToGameSoundEvents } from "@/game/ui/sound/gameSoundListener"

describe("game sound events", () => {
  const TEST_FIXTURES = {
    gameId: "a1b2c3d4e5f6g7h8i9j0k1l2",
    secondsRemaining: 10,
  } as const

  let events: GameSoundEvent[]
  let unsubscribe: () => void
  let unsubscribeFailingListener: (() => void) | undefined

  beforeEach(() => {
    events = []
    unsubscribe = subscribeToGameSoundEvents((event) => events.push(event))
  })

  afterEach(() => {
    unsubscribe()
    unsubscribeFailingListener?.()
    vi.restoreAllMocks()
  })

  it("publishes each semantic event to subscribed listeners", () => {
    gameSoundEvents.messageReceived(TEST_FIXTURES.gameId)
    gameSoundEvents.error(TEST_FIXTURES.gameId)
    gameSoundEvents.roundStarted(TEST_FIXTURES.gameId)
    gameSoundEvents.success(TEST_FIXTURES.gameId)
    gameSoundEvents.failure(TEST_FIXTURES.gameId)
    gameSoundEvents.passed(TEST_FIXTURES.gameId)
    gameSoundEvents.bonus(TEST_FIXTURES.gameId)
    gameSoundEvents.roundEnded(TEST_FIXTURES.gameId)
    gameSoundEvents.countdownTick(
      TEST_FIXTURES.gameId,
      TEST_FIXTURES.secondsRemaining
    )

    expect(events).toEqual([
      { type: "message-received", gameId: TEST_FIXTURES.gameId },
      { type: "error", gameId: TEST_FIXTURES.gameId },
      { type: "round-started", gameId: TEST_FIXTURES.gameId },
      { type: "success", gameId: TEST_FIXTURES.gameId },
      { type: "failure", gameId: TEST_FIXTURES.gameId },
      { type: "passed", gameId: TEST_FIXTURES.gameId },
      { type: "bonus", gameId: TEST_FIXTURES.gameId },
      { type: "round-ended", gameId: TEST_FIXTURES.gameId },
      {
        type: "countdown-tick",
        gameId: TEST_FIXTURES.gameId,
        secondsRemaining: TEST_FIXTURES.secondsRemaining,
      },
    ])
  })

  it("stops delivering events after a listener unsubscribes", () => {
    unsubscribe()

    gameSoundEvents.error(TEST_FIXTURES.gameId)

    expect(events).toEqual([])
  })

  it("continues delivering to other listeners when a listener throws", () => {
    const listenerError = new Error("Audio playback is unavailable")
    const failingListener = vi.fn(() => {
      throw listenerError
    })
    unsubscribeFailingListener = subscribeToGameSoundEvents(failingListener)
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})

    gameSoundEvents.error(TEST_FIXTURES.gameId)

    expect(events).toEqual([{ type: "error", gameId: TEST_FIXTURES.gameId }])
    expect(errorSpy).toHaveBeenCalledWith(
      "Game sound event listener failed",
      listenerError
    )
  })
})
