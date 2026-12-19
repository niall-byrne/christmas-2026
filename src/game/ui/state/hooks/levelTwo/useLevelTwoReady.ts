"use client"

import { useCallback } from "react"
import type { LevelTwoReadyResponse } from "@/contracts/game/api/data/levelTwo"
import type { LevelTwoMutate } from "@/game/ui/state/hooks/levelTwo/useLevelTwoMutation"

export function useLevelTwoReady(gameId: string, mutate: LevelTwoMutate) {
  const setReadyForRound = useCallback(async () => {
    return mutate<LevelTwoReadyResponse>(
      `/api/v1/games/${encodeURIComponent(gameId)}/levels/2/ready`,
      { method: "POST" }
    )
  }, [gameId, mutate])

  const waitForRound = useCallback(async () => {
    return mutate<LevelTwoReadyResponse>(
      `/api/v1/games/${encodeURIComponent(gameId)}/levels/2/ready`,
      { method: "DELETE" }
    )
  }, [gameId, mutate])

  return { setReadyForRound, waitForRound }
}
