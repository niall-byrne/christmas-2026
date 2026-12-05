"use client"

import { useCallback } from "react"
import { GameMessageToast } from "@/game/ui/components/messages/GameMessageToast"
import { gameMessageState } from "@/game/ui/state/gameMessageState"
import { useGameMessages } from "@/game/ui/state/hooks/useGameMessages"

export function GameMessageToastStack({ gameId }: { gameId: string }) {
  const messages = useGameMessages(gameId)
  const dismiss = useCallback(
    (messageId: string) => gameMessageState.dismiss(gameId, messageId),
    [gameId]
  )

  if (messages.length === 0) return null

  return (
    <aside aria-label="Game messages" className="game-message-toast-stack">
      <ol
        aria-live="polite"
        aria-relevant="additions text"
        className="game-message-toast-list"
      >
        {[...messages].reverse().map((message) => (
          <GameMessageToast
            key={message.id}
            message={message}
            onDismiss={dismiss}
          />
        ))}
      </ol>
    </aside>
  )
}
