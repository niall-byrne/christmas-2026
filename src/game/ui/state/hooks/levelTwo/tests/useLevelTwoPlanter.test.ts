import { act, cleanup, renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
  LevelTwoPlanterActionType,
  type LevelTwoPlanterActionRequest,
} from "@/contracts/game/api/data/levelTwo"
import type { LevelTwoMutate } from "@/game/ui/state/hooks/levelTwo/useLevelTwoMutation"
import { useLevelTwoPlanter } from "@/game/ui/state/hooks/levelTwo/useLevelTwoPlanter"

describe("useLevelTwoPlanter", () => {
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
      label: "move left",
      body: {
        action: LevelTwoPlanterActionType.MOVE_LEFT,
      } as LevelTwoPlanterActionRequest,
    },
    {
      label: "move right",
      body: {
        action: LevelTwoPlanterActionType.MOVE_RIGHT,
      } as LevelTwoPlanterActionRequest,
    },
    {
      label: "sync position",
      body: {
        action: LevelTwoPlanterActionType.SYNC_POSITION,
      } as LevelTwoPlanterActionRequest,
    },
    {
      label: "plant",
      body: {
        action: LevelTwoPlanterActionType.PLANT,
        positionX: 20,
      } as LevelTwoPlanterActionRequest,
    },
  ])("when $label is requested", ({ body }) => {
    beforeEach(async () => {
      mutate = vi.fn().mockResolvedValue({ ok: true })
      const hook = renderHook(() =>
        useLevelTwoPlanter(
          TEST_FIXTURES.gameId,
          mutate as unknown as LevelTwoMutate
        )
      )
      await act(async () => {
        await hook.result.current(body)
      })
    })

    it("posts the exact planter action", () => {
      expect(mutate).toHaveBeenCalledWith(
        "/api/v1/games/a1b2c3d4e5f6g7h8i9j0k1l2/levels/2/planter",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      )
    })
  })
})
