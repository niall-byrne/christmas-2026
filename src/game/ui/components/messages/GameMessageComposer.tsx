"use client"

import { Send } from "lucide-react"
import { useState, type FormEvent } from "react"
import { MessageTextSchema } from "@/schemas/game/api/data/message"
import { Button } from "@/ui/components/primitives/button"
import { Input } from "@/ui/components/primitives/input"
import { gameMessageSend } from "@/game/ui/components/messages/gameMessageSend"
import { gameSoundEvents } from "@/game/ui/sound/gameSoundEventGenerator"

type GameMessageComposerProps = {
  gameId: string
  hasPlayerIdentity: boolean
}

export function GameMessageComposer({
  gameId,
  hasPlayerIdentity,
}: GameMessageComposerProps) {
  const [text, setText] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)

  if (!hasPlayerIdentity) return null

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (sending) return

    const parsedText = MessageTextSchema.safeParse(text)
    if (!parsedText.success) {
      gameSoundEvents.error(gameId)
      setError("Enter a message of 1 to 160 characters.")
      return
    }

    setError(null)
    setSending(true)
    try {
      await gameMessageSend(gameId, parsedText.data)
      setText("")
    } catch (caught) {
      gameSoundEvents.error(gameId)
      setError(
        caught instanceof Error
          ? caught.message
          : "The message could not be sent."
      )
    } finally {
      setSending(false)
    }
  }

  const characterCount = Array.from(text).length

  return (
    <form
      className="flex w-full min-w-0 items-start gap-2"
      onSubmit={handleSubmit}
      aria-busy={sending}
    >
      <div className="min-w-0 flex-1">
        <label className="sr-only" htmlFor={`game-message-${gameId}`}>
          Message
        </label>
        <Input
          id={`game-message-${gameId}`}
          value={text}
          onChange={(event) => {
            const nextText = event.target.value
            if (Array.from(nextText).length > 160) return
            setText(nextText)
            if (error) setError(null)
          }}
          placeholder="Write a message"
          autoComplete="off"
          maxLength={320}
          className="h-11 text-base"
          disabled={sending}
          aria-describedby={`game-message-help-${gameId}${error ? ` game-message-error-${gameId}` : ""}`}
          aria-invalid={Boolean(error)}
        />
        <div className="mt-1 flex items-center justify-end gap-2 text-sm text-foreground">
          <span id={`game-message-help-${gameId}`} className="hidden sm:inline">
            Press Enter to send
          </span>
          <span>{characterCount}/160</span>
        </div>
        {error && (
          <p
            id={`game-message-error-${gameId}`}
            className="mt-1 text-sm font-semibold text-red-800 dark:text-red-200"
            role="alert"
          >
            {error}
          </p>
        )}
      </div>
      <Button
        type="submit"
        className="min-h-11 min-w-11 gap-2"
        disabled={sending || characterCount === 0}
        aria-label={sending ? "Sending message" : "Send message"}
      >
        <Send aria-hidden="true" />
        <span className="sr-only sm:not-sr-only">
          {sending ? "Sending" : "Send"}
        </span>
      </Button>
    </form>
  )
}
