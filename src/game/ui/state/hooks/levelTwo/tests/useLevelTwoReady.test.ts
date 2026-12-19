import { act, cleanup, renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { LevelTwoMutate } from "@/game/ui/state/hooks/levelTwo/useLevelTwoMutation"
import { useLevelTwoReady } from "@/game/ui/state/hooks/levelTwo/useLevelTwoReady"

describe("useLevelTwoReady", () => {
  const TEST_FIXTURES = {
    gameId: "a1b2c3d4e5f6g7h8i9j0k1l2",
  } as const

  let mutate: ReturnType<typeof vi.fn>

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  describe.each([
    {
      label: "ready confirmation",
      call: (result: ReturnType<typeof useLevelTwoReady>) =>
        result.setReadyForRound(),
      method: "POST" as const,
    },
    {
      label: "waiting cancellation",
      call: (result: ReturnType<typeof useLevelTwoReady>) =>
        result.waitForRound(),
      method: "DELETE" as const,
    },
  ])("when $label is requested", ({ call, method }) => {
    beforeEach(async () => {
      mutate = vi.fn().mockResolvedValue({ ok: true })
      const hook = renderHook(() =>
        useLevelTwoReady(
          TEST_FIXTURES.gameId,
          mutate as unknown as LevelTwoMutate
        )
      )
      await act(async () => {
        await call(hook.result.current)
      })
    })

    it("calls the Level Two ready resource with the exact method", () => {
      expect(mutate).toHaveBeenCalledWith(
        "/api/v1/games/a1b2c3d4e5f6g7h8i9j0k1l2/levels/2/ready",
        { method }
      )
    })
  })
})
