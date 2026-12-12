import { act, cleanup, renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { useLobbyStateGame } from "@/game/ui/state/hooks/lobby/useLobbyStateGame"

type HookResult<T> = { current: T }

describe("useLobbyStateGame", () => {
  const TEST_FIXTURES = {
    roomPassword: "room-secret",
    updatedPassword: "new-password",
  } as const

  afterEach(() => {
    cleanup()
  })

  describe("when a password is included in the room link", () => {
    let result: HookResult<ReturnType<typeof useLobbyStateGame>>

    beforeEach(() => {
      result = renderHook(() =>
        useLobbyStateGame(TEST_FIXTURES.roomPassword)
      ).result
    })

    it("uses the linked password as the initial form value", () => {
      expect(result.current.password).toBe(TEST_FIXTURES.roomPassword)
    })
  })

  describe("when no password is included in the room link", () => {
    let result: HookResult<ReturnType<typeof useLobbyStateGame>>

    beforeEach(() => {
      result = renderHook(() => useLobbyStateGame(null)).result
    })

    it("starts with an empty password", () => {
      expect(result.current.password).toBe("")
    })
  })

  describe("when the user opens a waiting or leave confirmation", () => {
    let result: HookResult<ReturnType<typeof useLobbyStateGame>>

    beforeEach(() => {
      result = renderHook(() => useLobbyStateGame(null)).result
      act(() => {
        result.current.setWaitingOpen(true)
        result.current.setConfirmLeaveGame(true)
      })
    })

    it("stores the game-scoped dialog state", () => {
      expect(result.current.waitingOpen).toBe(true)
      expect(result.current.confirmLeaveGame).toBe(true)
    })
  })

  describe("when the room password changes", () => {
    let result: HookResult<ReturnType<typeof useLobbyStateGame>>

    beforeEach(() => {
      result = renderHook(() => useLobbyStateGame(null)).result
      act(() => result.current.setPassword(TEST_FIXTURES.updatedPassword))
    })

    it("keeps the edited password in game state", () => {
      expect(result.current.password).toBe(TEST_FIXTURES.updatedPassword)
    })
  })
})
