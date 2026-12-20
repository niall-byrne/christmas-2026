"use client"

import type { ReactNode } from "react"
import { AccessibilityToggle } from "@/ui/components/primitives/accessibility"
import { Button } from "@/ui/components/primitives/button"
import { gameActionStyles } from "@/game/ui/strings/actionStyles"
import { GameSoundToggle } from "@/game/ui/components/common/GameSoundToggle"
import { gameSoundEvents } from "@/game/ui/sound/gameSoundEventGenerator"

export function GameScreenShell({
  title,

  headerStatus,
  headerLeftStatus,
  readiness,
  onReadiness,
  readinessDisabled = false,
  readinessLabel = { ready: "READY!", waiting: "WAITING…" },
  identityLabel,
  hideTitle = false,
  leaveLabel,
  onLeave,
  children,
}: {
  title: string
  headerStatus?: ReactNode
  headerLeftStatus?: ReactNode
  readiness?: "ready" | "waiting" | null
  readinessLabel?: { ready: string; waiting: string }
  onReadiness?: () => void
  readinessDisabled?: boolean
  identityLabel?: string
  hideTitle?: boolean
  leaveLabel?: string
  onLeave?: () => void
  children: ReactNode
}) {
  const handleReadiness = () => {
    if (readiness === "ready") {
      gameSoundEvents.readyDeselected()
    } else {
      gameSoundEvents.readySelected()
    }
    onReadiness?.()
  }

  return (
    <main className="min-h-dvh bg-background text-foreground">
      <header className="sticky top-0 z-40 border-b-2 bg-background/95 px-4 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
          {hideTitle ? (
            <>
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2 sm:gap-3">
                {readiness && (
                  <Button
                    variant="outline"
                    className={`min-h-12 px-5 text-base font-black ${
                      readiness === "ready" ? gameActionStyles.ready : ""
                    }`}
                    data-game-sound-suppress="true"
                    onClick={handleReadiness}
                    disabled={readinessDisabled}
                  >
                    {readiness === "ready"
                      ? readinessLabel.ready
                      : readinessLabel.waiting}
                  </Button>
                )}
                {identityLabel && (
                  <span className="min-w-0 truncate rounded-lg border px-3 py-2 text-sm font-bold">
                    Playing as: {identityLabel}
                  </span>
                )}
                {headerLeftStatus}
              </div>
              <div className="ml-auto flex items-center gap-3">
                {headerStatus}
                <GameSoundToggle />
                <AccessibilityToggle />
                {leaveLabel && onLeave && (
                  <Button
                    variant="outline"
                    className={`min-h-12 ${gameActionStyles.cancel}`}
                    onClick={onLeave}
                  >
                    {leaveLabel}
                  </Button>
                )}
              </div>
            </>
          ) : (
            <>
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-3">
                <h1 className="text-lg font-bold sm:text-2xl">{title}</h1>
                {headerLeftStatus}
                {identityLabel && (
                  <span className="min-w-0 truncate rounded-lg border px-3 py-2 text-sm font-bold">
                    Playing as: {identityLabel}
                  </span>
                )}
              </div>
              <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-2 sm:gap-3">
                {headerStatus}
                {readiness && (
                  <Button
                    variant="outline"
                    className={`min-h-12 px-5 text-base font-black ${
                      readiness === "ready" ? gameActionStyles.ready : ""
                    }`}
                    data-game-sound-suppress="true"
                    onClick={handleReadiness}
                    disabled={readinessDisabled}
                  >
                    {readiness === "ready"
                      ? readinessLabel.ready
                      : readinessLabel.waiting}
                  </Button>
                )}
                <GameSoundToggle />
                <AccessibilityToggle />
                {leaveLabel && onLeave && (
                  <Button
                    variant="outline"
                    className={`min-h-12 ${gameActionStyles.cancel}`}
                    onClick={onLeave}
                  >
                    {leaveLabel}
                  </Button>
                )}
              </div>
            </>
          )}
        </div>
      </header>
      <div className="mx-auto max-w-5xl p-4 pb-[max(2rem,env(safe-area-inset-bottom))] sm:p-6">
        {children}
      </div>
    </main>
  )
}
