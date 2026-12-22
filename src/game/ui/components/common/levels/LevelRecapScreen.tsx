"use client"

import { useState, type ReactNode } from "react"
import { Button } from "@/ui/components/primitives/button"
import { ScrollArea } from "@/ui/components/primitives/scrollArea"
import { GameScreenShell } from "@/game/ui/components/common/GameScreenShell"

export function LevelRecapScreen({
  title,
  identityLabel,
  recapTitle,
  teamScoreLabel,
  teamScore,
  statusItems,
  playerRowsTitle,
  playerRows,
  doneLabel,
  workingLabel,
  inFlight,
  mutationError,
  onDone,
}: {
  title: string
  identityLabel?: string
  recapTitle: string
  teamScoreLabel: string
  teamScore: number
  statusItems: ReactNode
  playerRowsTitle: string
  playerRows: ReactNode
  doneLabel: string
  workingLabel: string
  inFlight: boolean
  mutationError: string | null
  onDone: () => void | Promise<void>
}) {
  const [waitingForAllPlayers, setWaitingForAllPlayers] = useState(false)

  async function handleDone() {
    setWaitingForAllPlayers(true)
    await onDone()
  }

  return (
    <GameScreenShell title={title} identityLabel={identityLabel}>
      <section className="mx-auto max-w-2xl rounded-xl border-2 p-4 sm:p-6">
        <h2 className="text-2xl font-bold">{recapTitle}</h2>
        <div className="mt-5 rounded-lg border-2 px-4 py-5 text-center">
          <p className="font-bold">{teamScoreLabel}</p>
          <strong className="text-4xl">{teamScore}</strong>
        </div>
        <div className="mt-4 space-y-2">{statusItems}</div>
        <ScrollArea
          label={playerRowsTitle}
          maxHeight="32dvh"
          className="mt-5 rounded-lg border-2"
        >
          <h3 className="sticky top-0 border-b-2 bg-background px-4 py-3 font-black">
            {playerRowsTitle}
          </h3>
          {playerRows}
        </ScrollArea>
        {mutationError && (
          <p
            role="alert"
            className="mt-4 font-semibold text-red-900 dark:text-red-100"
          >
            {mutationError}
          </p>
        )}
        <Button
          className="mt-5 min-h-12 w-full text-base font-black"
          disabled={inFlight || waitingForAllPlayers}
          onClick={() => void handleDone()}
        >
          {inFlight
            ? workingLabel
            : waitingForAllPlayers
              ? "Waiting for all players..."
              : doneLabel}
        </Button>
      </section>
    </GameScreenShell>
  )
}
