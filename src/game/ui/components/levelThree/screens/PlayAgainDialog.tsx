"use client"

import { useState, type FormEvent } from "react"
import { Button } from "@/ui/components/primitives/button"
import { Input } from "@/ui/components/primitives/input"
import { GameModal } from "@/game/ui/components/common/GameModal"
import { levelThreeCopy } from "@/game/ui/strings/levelThree"

async function responseError(response: Response) {
  try {
    const body: unknown = await response.json()
    if (
      typeof body === "object" &&
      body !== null &&
      "message" in body &&
      typeof body.message === "string"
    ) {
      return body.message
    }
  } catch {}
  return levelThreeCopy.requestFailed(response.status)
}

export function PlayAgainDialog({
  gameId,
  onCreated,
  onClose,
}: {
  gameId: string
  onCreated: (gameId: string, password: string) => boolean
  onClose: () => void
}) {
  const [password, setPassword] = useState("")
  const [inFlight, setInFlight] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (inFlight || !password.trim()) return

    const normalizedPassword = password.trim()
    setInFlight(true)
    setError(null)
    try {
      const response = await fetch(
        `/api/v1/games/${encodeURIComponent(gameId)}/rematch`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ password: normalizedPassword }),
        }
      )
      if (!response.ok) throw new Error(await responseError(response))

      let created: unknown
      try {
        created = await response.json()
      } catch {
        throw new Error(levelThreeCopy.invalidGameResponse)
      }
      if (
        typeof created !== "object" ||
        created === null ||
        !("gameId" in created) ||
        typeof created.gameId !== "string"
      ) {
        throw new Error(levelThreeCopy.invalidGameId)
      }

      if (!onCreated(created.gameId, normalizedPassword)) {
        throw new Error(levelThreeCopy.invalidGameId)
      }
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : levelThreeCopy.createGameError
      )
    } finally {
      setInFlight(false)
    }
  }

  return (
    <GameModal title={levelThreeCopy.playAgain} onClose={onClose}>
      <form className="space-y-4" onSubmit={submit}>
        <label className="block font-bold" htmlFor="play-again-password">
          {levelThreeCopy.playAgainPasswordLabel}
        </label>
        <Input
          id="play-again-password"
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
          maxLength={128}
          disabled={inFlight}
        />
        {error && (
          <p role="alert" className="font-bold text-red-800 dark:text-red-200">
            {error}
          </p>
        )}
        <div className="flex gap-3">
          <Button
            type="submit"
            className="min-h-12 flex-1"
            disabled={inFlight || !password.trim()}
          >
            {inFlight
              ? levelThreeCopy.creatingGame
              : levelThreeCopy.createNewGame}
          </Button>
          <Button
            type="button"
            variant="outline"
            className="min-h-12"
            onClick={onClose}
            disabled={inFlight}
          >
            {levelThreeCopy.cancel}
          </Button>
        </div>
      </form>
    </GameModal>
  )
}
