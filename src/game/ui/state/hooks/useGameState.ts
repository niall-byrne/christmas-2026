"use client"

import { useEffect, useSyncExternalStore } from "react"
import { gameClientState } from "@/game/ui/state/clientState"
import { subscribeToGameState } from "@/game/ui/client/subscription"

export function useGameState(gameId: string, enabled = true) {
  const state = useSyncExternalStore(
    (listener) => gameClientState.subscribe(gameId, listener),
    () => gameClientState.getSnapshot(gameId),
    () => null
  )

  useEffect(() => {
    if (!enabled) return
    return subscribeToGameState(gameId)
  }, [enabled, gameId])

  return state
}
