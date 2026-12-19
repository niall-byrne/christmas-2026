import { act, cleanup, renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
  LevelTwoDecoratorActionType,
  LevelTwoOrnamentKind,
  type LevelTwoDecoratorActionRequest,
  type LevelTwoDecoratorActionResponse,
} from "@/contracts/game/api/data/levelTwo"
import type { LevelTwoMutate } from "@/game/ui/state/hooks/levelTwo/useLevelTwoMutation"
import { gameSoundEvents } from "@/game/ui/sound/gameSoundEventGenerator"
import { useLevelTwoDecorator } from "@/game/ui/state/hooks/levelTwo/useLevelTwoDecorator"

describe("useLevelTwoDecorator", () => {
  const TEST_FIXTURES = {
    gameId: "a1b2c3d4e5f6g7h8i9j0k1l2",
  } as const

  describe.each([
    {
      label: "drop",
      body: {
        action: LevelTwoDecoratorActionType.DROP,
        kind: LevelTwoOrnamentKind.STANDARD,
      } as LevelTwoDecoratorActionRequest,
      response: {
        action: LevelTwoDecoratorActionType.DROP,
        activeDrops: [],
        levelTwoPoints: 0,
        teamScore: 0,
      } as LevelTwoDecoratorActionResponse,
      soundMethod: "levelTwoOrnamentDropped" as const,
    },
    {
      label: "successful land",
      body: {
        action: LevelTwoDecoratorActionType.LAND,
        dropId: "drop-1",
        landedAtX: 20,
      } as LevelTwoDecoratorActionRequest,
      response: {
        action: LevelTwoDecoratorActionType.LAND,
        activeDrops: [],
        landed: true,
        award: 10,
        levelTwoPoints: 10,
        teamScore: 10,
      } as LevelTwoDecoratorActionResponse,
      soundMethod: "levelTwoOrnamentLanded" as const,
    },
    {
      label: "missed land",
      body: {
        action: LevelTwoDecoratorActionType.LAND,
        dropId: "drop-1",
        landedAtX: 20,
      } as LevelTwoDecoratorActionRequest,
      response: {
        action: LevelTwoDecoratorActionType.LAND,
        activeDrops: [],
        landed: false,
        levelTwoPoints: 0,
        teamScore: 0,
      } as LevelTwoDecoratorActionResponse,
      soundMethod: "levelTwoOrnamentMissed" as const,
    },
  ])("when $label is performed", ({ body, response, soundMethod }) => {
    let mutate: ReturnType<typeof vi.fn>

    beforeEach(async () => {
      vi.spyOn(gameSoundEvents, soundMethod)
      mutate = vi.fn().mockResolvedValue(response)
      const hook = renderHook(() =>
        useLevelTwoDecorator(
          TEST_FIXTURES.gameId,
          mutate as unknown as LevelTwoMutate
        )
      )
      await act(async () => {
        await hook.result.current(body)
      })
    })

    afterEach(() => {
      cleanup()
      vi.restoreAllMocks()
    })

    it("posts the decorator action and publishes the matching sound", () => {
      expect(mutate).toHaveBeenCalledWith(
        "/api/v1/games/a1b2c3d4e5f6g7h8i9j0k1l2/levels/2/decorator",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      )
      expect(gameSoundEvents[soundMethod]).toHaveBeenCalledWith(
        TEST_FIXTURES.gameId
      )
    })
  })
})
