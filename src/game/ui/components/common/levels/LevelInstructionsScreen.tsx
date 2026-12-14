"use client"

import type { ReactNode } from "react"
import { Button } from "@/ui/components/primitives/button"
import { ScrollArea } from "@/ui/components/primitives/scrollArea"
import { GameScreenShell } from "@/game/ui/components/common/GameScreenShell"

export function LevelInstructionsScreen({
  title,
  instructionsTitle,
  instructionsLabel,
  ready,
  inFlight,
  mutationError,
  readyLabel,
  waitingLabel,
  workingLabel,
  loadingLabel = workingLabel,
  onReady,
  onWait,
  children,
}: {
  title: string
  instructionsTitle: string
  instructionsLabel: string
  ready: boolean | null
  inFlight: boolean
  mutationError: string | null
  readyLabel: string
  waitingLabel: string
  workingLabel: string
  loadingLabel?: string
  onReady: () => void
  onWait: () => void
  children: ReactNode
}) {
  return (
    <GameScreenShell title={title}>
      <section className="mx-auto max-w-2xl rounded-xl border-2 p-4 sm:p-6">
        <h2 className="text-2xl font-bold">{instructionsTitle}</h2>
        <ScrollArea
          label={instructionsLabel}
          maxHeight="50dvh"
          className="mt-4 pr-2"
        >
          <div className="space-y-4 text-base leading-relaxed">{children}</div>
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
          className="mt-6 min-h-12 w-full text-base font-black"
          onClick={ready === true ? onWait : onReady}
          disabled={inFlight || ready === null}
        >
          {inFlight
            ? workingLabel
            : ready === null
              ? loadingLabel
              : ready
                ? waitingLabel
                : readyLabel}
        </Button>
      </section>
    </GameScreenShell>
  )
}
