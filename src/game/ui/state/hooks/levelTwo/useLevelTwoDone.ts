"use client"

import { useCallback } from "react"
import type { LevelTwoDoneResponse } from "@/contracts/game/api/data/levelTwo"
import type { LevelTwoMutate } from "@/game/ui/state/hooks/levelTwo/useLevelTwoMutation"

export function useLevelTwoDone(gameId: string, mutate: LevelTwoMutate) {
  return useCallback(async () => {
    return mutate<LevelTwoDoneResponse>(
      `/api/v1/games/${encodeURIComponent(gameId)}/levels/2/done`,
      { method: "POST" }
    )
  }, [gameId, mutate])
}
