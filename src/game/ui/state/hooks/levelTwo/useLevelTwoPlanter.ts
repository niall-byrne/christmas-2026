"use client"

import { useCallback } from "react"
import type { LevelTwoPlanterActionRequest } from "@/contracts/game/api/data/levelTwo"
import type { LevelTwoMutate } from "@/game/ui/state/hooks/levelTwo/useLevelTwoMutation"

export function useLevelTwoPlanter(gameId: string, mutate: LevelTwoMutate) {
  return useCallback(
    async (body: LevelTwoPlanterActionRequest) => {
      return mutate<unknown>(
        `/api/v1/games/${encodeURIComponent(gameId)}/levels/2/planter`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      )
    },
    [gameId, mutate]
  )
}
