"use client"

import { useCallback } from "react"
import type { LevelTwoRole } from "@/contracts/game/api/data/levelTwo"
import type { LevelTwoMutate } from "@/game/ui/state/hooks/levelTwo/useLevelTwoMutation"

export function useLevelTwoRole(gameId: string, mutate: LevelTwoMutate) {
  const selectRole = useCallback(
    async (role: LevelTwoRole) => {
      return mutate<unknown>(
        `/api/v1/games/${encodeURIComponent(gameId)}/levels/2/role`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ role }),
        }
      )
    },
    [gameId, mutate]
  )

  const deselectRole = useCallback(async () => {
    return mutate<unknown>(
      `/api/v1/games/${encodeURIComponent(gameId)}/levels/2/role`,
      { method: "DELETE" }
    )
  }, [gameId, mutate])

  return { selectRole, deselectRole }
}
