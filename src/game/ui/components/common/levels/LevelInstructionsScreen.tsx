"use client"

import { useEffect, useRef, type ReactNode } from "react"
import { Button } from "@/ui/components/primitives/button"
import { ScrollArea } from "@/ui/components/primitives/scrollArea"
import { GameScreenShell } from "@/game/ui/components/common/GameScreenShell"
import { GameCountdown } from "@/game/ui/components/common/GameCountdown"
import { useCountdownTimer } from "@/game/ui/state/hooks/useCountdownTimer"
import { gameActionStyles } from "@/game/ui/strings/actionStyles"
import { gameSoundEvents } from "@/game/ui/sound/gameSoundEventGenerator"

export function LevelInstructionsScreen({
  title,
  identityLabel,
  gameId,
  instructionsTitle,
  instructionsLabel,
  ready,
  inFlight,
  mutationError,
  readyLabel,
  waitingLabel,
  workingLabel,
  loadingLabel = workingLabel,
  waitingForPlayersLabel,
  countdownPrefix,
  countdownSecondsLabel,
  countdownAnnouncement,
  countdownEndsAt,
  serverOffsetMs = 0,
  onReady,
  onWait,
  children,
}: {
  title: string
  identityLabel?: string
  gameId?: string
  instructionsTitle: string
  instructionsLabel: string
  ready: boolean | null
  inFlight: boolean
  mutationError: string | null
  readyLabel: string
  waitingLabel: string
  workingLabel: string
  loadingLabel?: string
  waitingForPlayersLabel: string
  countdownPrefix: string
  countdownSecondsLabel: string
  countdownAnnouncement: (seconds: number) => string
  countdownEndsAt?: string | null
  serverOffsetMs?: number
  onReady: () => void
  onWait: () => void
  children: ReactNode
}) {
  const waiting = ready === true || countdownEndsAt != null
  const instructionsRef = useRef<HTMLDivElement>(null)
  const sectionRef = useRef<HTMLElement>(null)
  const countdown = useCountdownTimer(
    countdownEndsAt !== null && countdownEndsAt !== undefined,
    15,
    countdownEndsAt,
    serverOffsetMs,
    gameId
  )

  useEffect(() => {
    if (countdownEndsAt == null) return
    if (instructionsRef.current) {
      instructionsRef.current.scrollTop = instructionsRef.current.scrollHeight
    }
    sectionRef.current?.scrollIntoView?.({ block: "end", behavior: "smooth" })
  }, [countdownEndsAt])

  return (
    <GameScreenShell title={title} identityLabel={identityLabel}>
      <section
        ref={sectionRef}
        className="mx-auto max-w-2xl rounded-xl border-2 p-4 sm:p-6"
      >
        {instructionsTitle && (
          <h2 className="text-2xl font-bold">{instructionsTitle}</h2>
        )}
        <ScrollArea
          ref={instructionsRef}
          label={instructionsLabel}
          maxHeight="36dvh"
          className="mt-4 pr-2"
        >
          <div className="space-y-4 text-base leading-relaxed">{children}</div>
        </ScrollArea>
        {waiting && countdownEndsAt == null && (
          <p
            role="status"
            aria-live="polite"
            className="mt-5 rounded-lg border-2 border-amber-950 bg-amber-100 px-4 py-3 text-center font-black text-amber-950"
          >
            {waitingForPlayersLabel}
          </p>
        )}
        {countdown !== null && countdown > 0 && (
          <GameCountdown
            countdown={countdown}
            prefix={countdownPrefix}
            secondsLabel={countdownSecondsLabel}
            announcement={countdownAnnouncement(countdown)}
          />
        )}
        {mutationError && (
          <p
            role="alert"
            className="mt-4 font-semibold text-red-900 dark:text-red-100"
          >
            {mutationError}
          </p>
        )}
        <Button
          variant="outline"
          className={`mt-6 min-h-12 w-full text-base font-black ${
            waiting ? gameActionStyles.cancel : gameActionStyles.ready
          }`}
          data-game-sound-suppress="true"
          onClick={() => {
            if (waiting) {
              gameSoundEvents.readyDeselected()
              onWait()
            } else {
              gameSoundEvents.readySelected()
              onReady()
            }
          }}
          disabled={inFlight || ready === null}
        >
          {inFlight
            ? workingLabel
            : ready === null
              ? loadingLabel
              : waiting
                ? waitingLabel
                : readyLabel}
        </Button>
      </section>
    </GameScreenShell>
  )
}
