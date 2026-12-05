"use client"

import { useState, type FormEvent } from "react"
import { GameMessageComposer } from "@/game/ui/components/messages/GameMessageComposer"
import { GameMessageToastStack } from "@/game/ui/components/messages/GameMessageToastStack"
import { Button } from "@/ui/components/primitives/button"
import { AccessibilityToggle } from "@/ui/components/primitives/accessibility"
import { Input } from "@/ui/components/primitives/input"

type ActiveDemo = {
  gameId: string
  playerName: string
}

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
  } catch {
    // Use the status-based message below when the response is not JSON.
  }
  return `Request failed (${response.status}).`
}

export default function HomePage() {
  const [playerName, setPlayerName] = useState("Player")
  const [activeDemo, setActiveDemo] = useState<ActiveDemo | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [starting, setStarting] = useState(false)

  async function startDemo(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (starting) return

    setStarting(true)
    setError(null)
    try {
      const normalizedName = playerName.trim()
      const createResponse = await fetch("/api/v1/games", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Message demo",
          password: crypto.randomUUID(),
          bonusCard: "Message demo bonus",
          cards: [
            {
              recipient: normalizedName,
              identifier: "message-demo-card",
            },
          ],
        }),
      })
      if (!createResponse.ok) {
        throw new Error(await responseError(createResponse))
      }

      const created: unknown = await createResponse.json()
      if (
        typeof created !== "object" ||
        created === null ||
        !("gameId" in created) ||
        typeof created.gameId !== "string"
      ) {
        throw new Error("The game was created, but its ID was missing.")
      }
      const gameId = created.gameId

      const claimResponse = await fetch(
        `/api/v1/games/${encodeURIComponent(gameId)}/players`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: normalizedName }),
        }
      )
      if (!claimResponse.ok) {
        throw new Error(await responseError(claimResponse))
      }

      setActiveDemo({ gameId, playerName: normalizedName })
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "The message demo could not be started."
      )
    } finally {
      setStarting(false)
    }
  }

  return (
    <main className="container mx-auto min-h-dvh max-w-3xl p-4 sm:p-8">
      <header className="mb-10 flex items-center justify-between gap-4">
        <h1 className="text-2xl font-bold sm:text-3xl">Game messages</h1>
        <AccessibilityToggle />
      </header>

      {activeDemo ? (
        <section
          aria-labelledby="message-demo-title"
          className="rounded-xl border bg-card p-4 shadow-sm sm:p-6"
        >
          <h2 id="message-demo-title" className="text-xl font-bold">
            Send a test message
          </h2>
          <p className="mt-2 text-base break-all">
            Playing as <strong>{activeDemo.playerName}</strong> · Game ID:{" "}
            <code>{activeDemo.gameId}</code>
          </p>
          <div className="mt-6">
            <GameMessageComposer gameId={activeDemo.gameId} hasPlayerIdentity />
          </div>
          <GameMessageToastStack gameId={activeDemo.gameId} />
        </section>
      ) : (
        <section
          aria-labelledby="message-demo-title"
          className="rounded-xl border bg-card p-4 shadow-sm sm:p-6"
        >
          <h2 id="message-demo-title" className="text-xl font-bold">
            Try the message feature
          </h2>
          <p className="mt-2 text-base">
            Start a temporary game, then send yourself a message to see it
            appear as a toast.
          </p>
          <form className="mt-6 space-y-4" onSubmit={startDemo}>
            <div>
              <label
                htmlFor="message-demo-player-name"
                className="mb-1 block text-base font-semibold"
              >
                Your player name
              </label>
              <Input
                id="message-demo-player-name"
                value={playerName}
                onChange={(event) => setPlayerName(event.target.value)}
                maxLength={80}
                required
                disabled={starting}
              />
            </div>
            <Button
              type="submit"
              className="min-h-11 w-full sm:w-auto"
              disabled={starting || playerName.trim().length === 0}
            >
              {starting ? "Starting demo…" : "Start message demo"}
            </Button>
            {error && (
              <p
                role="alert"
                className="font-semibold text-red-800 dark:text-red-200"
              >
                {error}
              </p>
            )}
          </form>
        </section>
      )}
    </main>
  )
}
