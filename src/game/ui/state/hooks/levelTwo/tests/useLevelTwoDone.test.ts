import { act, cleanup, renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { LevelTwoMutate } from "@/game/ui/state/hooks/levelTwo/useLevelTwoMutation"
import { useLevelTwoDone } from "@/game/ui/state/hooks/levelTwo/useLevelTwoDone"

describe("useLevelTwoDone", () => {
  const TEST_FIXTURES = {
    gameId: "a1b2c3d4e5f6g7h8i9j0k1l2",
  } as const

  let mutate: ReturnType<typeof vi.fn>

  beforeEach(async () => {
    mutate = vi.fn().mockResolvedValue({ currentLevel: 3 })
    const hook = renderHook(() =>
      useLevelTwoDone(TEST_FIXTURES.gameId, mutate as unknown as LevelTwoMutate)
    )
    await act(async () => {
      await hook.result.current()
    })
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it("posts the Level Two completion action", () => {
    expect(mutate).toHaveBeenCalledWith(
      "/api/v1/games/a1b2c3d4e5f6g7h8i9j0k1l2/levels/2/done",
      { method: "POST" }
    )
  })
})
