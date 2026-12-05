"use client"

import { useEffect, useSyncExternalStore } from "react"
import { subscribeToGameState } from "@/game/ui/client/subscription"
import {
  EMPTY_GAME_MESSAGES,
  gameMessageState,
} from "@/game/ui/state/gameMessageState"

export function useGameMessages(gameId: string) {
  const messages = useSyncExternalStore(
    (listener) => gameMessageState.subscribe(gameId, listener),
    () => gameMessageState.getSnapshot(gameId),
    () => EMPTY_GAME_MESSAGES
  )

  useEffect(() => subscribeToGameState(gameId), [gameId])

  return messages
}
