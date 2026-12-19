import { act, cleanup, renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { LevelTwoRole } from "@/contracts/game/api/data/levelTwo"
import type { LevelTwoMutate } from "@/game/ui/state/hooks/levelTwo/useLevelTwoMutation"
import { useLevelTwoRole } from "@/game/ui/state/hooks/levelTwo/useLevelTwoRole"

describe("useLevelTwoRole", () => {
  const TEST_FIXTURES = {
    gameId: "a1b2c3d4e5f6g7h8i9j0k1l2",
  } as const

  let mutate: ReturnType<typeof vi.fn>

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  describe("when a role is selected", () => {
    beforeEach(async () => {
      mutate = vi.fn().mockResolvedValue({ ok: true })
      const hook = renderHook(() =>
        useLevelTwoRole(
          TEST_FIXTURES.gameId,
          mutate as unknown as LevelTwoMutate
        )
      )
      await act(async () => {
        await hook.result.current.selectRole(LevelTwoRole.DECORATOR)
      })
    })

    it("posts the selected role to the role resource", () => {
      expect(mutate).toHaveBeenCalledWith(
        "/api/v1/games/a1b2c3d4e5f6g7h8i9j0k1l2/levels/2/role",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ role: LevelTwoRole.DECORATOR }),
        }
      )
    })
  })

  describe("when a role is deselected", () => {
    beforeEach(async () => {
      mutate = vi.fn().mockResolvedValue({ ok: true })
      const hook = renderHook(() =>
        useLevelTwoRole(
          TEST_FIXTURES.gameId,
          mutate as unknown as LevelTwoMutate
        )
      )
      await act(async () => {
        await hook.result.current.deselectRole()
      })
    })

    it("deletes the current role", () => {
      expect(mutate).toHaveBeenCalledWith(
        "/api/v1/games/a1b2c3d4e5f6g7h8i9j0k1l2/levels/2/role",
        { method: "DELETE" }
      )
    })
  })
})
