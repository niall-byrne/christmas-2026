"use client"

import { X } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import type { GameMessage } from "@/game/ui/state/gameMessageState"
import { Button } from "@/ui/components/primitives/button"

const TOAST_DURATION_MS = 3_000

export function GameMessageToast({
  message,
  onDismiss,
}: {
  message: GameMessage
  onDismiss: (messageId: string) => void
}) {
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const remainingMs = useRef(TOAST_DURATION_MS)
  const startedAt = useRef<number | null>(null)
  const paused = hovered || focused

  useEffect(() => {
    if (paused) return

    startedAt.current = Date.now()
    const timeout = setTimeout(() => onDismiss(message.id), remainingMs.current)
    return () => {
      clearTimeout(timeout)
      if (startedAt.current !== null) {
        remainingMs.current = Math.max(
          0,
          remainingMs.current - (Date.now() - startedAt.current)
        )
        startedAt.current = null
      }
    }
  }, [message.id, onDismiss, paused])

  return (
    <li
      className="game-message-toast"
      style={{
        borderInlineStartColor: message.sender.teamColor ?? undefined,
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setFocused(false)
        }
      }}
    >
      <div className="game-message-toast-content">
        <div className="game-message-toast-copy">
          <p className="game-message-toast-sender">
            {message.sender.name}
            {message.sender.teamName && (
              <span className="font-medium"> · {message.sender.teamName}</span>
            )}
          </p>
          <p className="game-message-toast-text">{message.text}</p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="game-message-toast-dismiss"
          aria-label={`Dismiss message from ${message.sender.name}`}
          onClick={() => onDismiss(message.id)}
        >
          <X aria-hidden="true" />
        </Button>
      </div>
    </li>
  )
}
