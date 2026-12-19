"use client"

import { useCallback } from "react"
import {
  LevelTwoDecoratorActionType,
  type LevelTwoDecoratorActionRequest,
  type LevelTwoDecoratorActionResponse,
} from "@/contracts/game/api/data/levelTwo"
import type { LevelTwoMutate } from "@/game/ui/state/hooks/levelTwo/useLevelTwoMutation"
import { gameSoundEvents } from "@/game/ui/sound/gameSoundEventGenerator"

export function useLevelTwoDecorator(gameId: string, mutate: LevelTwoMutate) {
  return useCallback(
    async (body: LevelTwoDecoratorActionRequest) => {
      const response = await mutate<LevelTwoDecoratorActionResponse>(
        `/api/v1/games/${encodeURIComponent(gameId)}/levels/2/decorator`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      )
      if (!response) return null
      if (body.action === LevelTwoDecoratorActionType.DROP) {
        gameSoundEvents.levelTwoOrnamentDropped(gameId)
      } else if (response.landed) {
        gameSoundEvents.levelTwoOrnamentLanded(gameId)
      } else {
        gameSoundEvents.levelTwoOrnamentMissed(gameId)
      }
      return response
    },
    [gameId, mutate]
  )
}
