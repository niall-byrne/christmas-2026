import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { GameSoundEvent } from "@/game/ui/sound/gameSoundEventChannel"
import { gameSoundEvents } from "@/game/ui/sound/gameSoundEventGenerator"
import { subscribeToGameSoundEvents } from "@/game/ui/sound/gameSoundListener"
import {
  GAME_SOUND_EVENT_SCENARIOS,
  GAME_SOUND_TEST_FIXTURES,
} from "@/game/ui/sound/tests/__scenarios__/gameSoundEventScenarios"

describe("game sound events", () => {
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

  const invokeSoundEvent = (methodName: string, args: readonly unknown[]) => {
    const method = Reflect.get(gameSoundEvents, methodName) as (
      ...methodArgs: unknown[]
    ) => void
    Reflect.apply(method, gameSoundEvents, [...args])
  }

  describe.each(GAME_SOUND_EVENT_SCENARIOS)(
    "$label event",
    ({ methodName, args, expected }) => {
      beforeEach(() => invokeSoundEvent(methodName, args))

      it("publishes the expected event", () => {
        expect(events).toEqual([expected])
      })
    }
  )

  it("stops delivering events after a listener unsubscribes", () => {
    unsubscribe()

    gameSoundEvents.error(GAME_SOUND_TEST_FIXTURES.gameId)

    expect(events).toEqual([])
  })

  it("continues delivering to other listeners when a listener throws", () => {
    const listenerError = new Error("Audio playback is unavailable")
    const failingListener = vi.fn(() => {
      throw listenerError
    })
    unsubscribeFailingListener = subscribeToGameSoundEvents(failingListener)
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})

    gameSoundEvents.error(GAME_SOUND_TEST_FIXTURES.gameId)

    expect(events).toEqual([
      { type: "error", gameId: GAME_SOUND_TEST_FIXTURES.gameId },
    ])
    expect(errorSpy).toHaveBeenCalledWith(
      "Game sound event listener failed",
      listenerError
    )
  })
})
