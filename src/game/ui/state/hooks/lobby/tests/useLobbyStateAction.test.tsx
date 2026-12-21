import { act, cleanup, renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { useLobbyStateAction } from "@/game/ui/state/hooks/lobby/useLobbyStateAction"

type HookResult<T> = { result: { current: T } }

describe("useLobbyStateAction", () => {
  const TEST_FIXTURES = {
    result: "action complete",
  } as const

  let hook: HookResult<ReturnType<typeof useLobbyStateAction>>
  let actionResult: unknown

  afterEach(() => {
    cleanup()
  })

  describe("when an action completes", () => {
    beforeEach(async () => {
      hook = renderHook(() => useLobbyStateAction())
      await act(async () => {
        actionResult = await hook.result.current.run(
          async () => TEST_FIXTURES.result
        )
      })
    })

    it("returns the action result and clears the in-flight state", () => {
      expect(actionResult).toBe(TEST_FIXTURES.result)
      expect(hook.result.current.inFlight).toBe(false)
    })
  })

  describe("while another action is already running", () => {
    let concurrentResult: unknown
    let resolveActiveAction: (() => void) | undefined

    beforeEach(async () => {
      hook = renderHook(() => useLobbyStateAction())
      await act(async () => {
        void hook.result.current.run(
          () =>
            new Promise<void>((resolve) => {
              resolveActiveAction = resolve
            })
        )
        concurrentResult = await hook.result.current.run(async () => "blocked")
      })
    })

    afterEach(async () => {
      if (resolveActiveAction) {
        await act(async () => resolveActiveAction?.())
      }
    })

    it("rejects concurrent invocation while preserving the active action", () => {
      expect(concurrentResult).toBeNull()
      expect(hook.result.current.inFlight).toBe(true)
    })
  })

  describe("while an action is pending", () => {
    let resolveAction: (() => void) | undefined

    beforeEach(async () => {
      hook = renderHook(() => useLobbyStateAction())
      await act(async () => {
        void hook.result.current.run(
          () =>
            new Promise<void>((resolve) => {
              resolveAction = resolve
            })
        )
      })
    })

    afterEach(async () => {
      if (resolveAction) {
        await act(async () => resolveAction?.())
      }
    })

    it("marks the action as in flight until it resolves", () => {
      expect(hook.result.current.inFlight).toBe(true)
    })
  })
})
