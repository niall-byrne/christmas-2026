"use client"

import { useState, type FormEvent } from "react"
import { Button } from "@/ui/components/primitives/button"
import { Input } from "@/ui/components/primitives/input"
import { GameModal } from "@/game/ui/components/common/GameModal"
import { buildPlayAgainUrl } from "@/game/ui/components/levelThree/playAgainUrl"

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
  return `Request failed (${response.status}).`
}

export function PlayAgainDialog({
  gameId,
  onClose,
}: {
  gameId: string
  onClose: () => void
}) {
  const [password, setPassword] = useState("")
  const [inFlight, setInFlight] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (inFlight || !password.trim()) return

    setInFlight(true)
    setError(null)
    try {
      const response = await fetch(
        `/api/v1/games/${encodeURIComponent(gameId)}/rematch`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ password: password.trim() }),
        }
      )
      if (!response.ok) throw new Error(await responseError(response))

      const created: unknown = await response.json()
      if (
        typeof created !== "object" ||
        created === null ||
        !("gameId" in created) ||
        typeof created.gameId !== "string"
      ) {
        throw new Error("The game was created, but its ID was invalid.")
      }

      const url = buildPlayAgainUrl(
        window.location.origin,
        created.gameId,
        password
      )
      if (!url) throw new Error("The game was created, but its ID was invalid.")
      window.location.assign(url)
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Could not create a new game. Please try again."
      )
    } finally {
      setInFlight(false)
    }
  }

  return (
    <GameModal title="Play Again" onClose={onClose}>
      <form className="space-y-4" onSubmit={submit}>
        <label className="block font-bold" htmlFor="play-again-password">
          New room password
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
            {inFlight ? "Creating…" : "Create New Game"}
          </Button>
          <Button
            type="button"
            variant="outline"
            className="min-h-12"
            onClick={onClose}
            disabled={inFlight}
          >
            Cancel
          </Button>
        </div>
      </form>
    </GameModal>
  )
}
