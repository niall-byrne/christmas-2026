"use client"

import type { ReactNode } from "react"
import { Menu, X } from "lucide-react"
import { AccessibilityToggle } from "@/ui/components/primitives/accessibility"
import { Button } from "@/ui/components/primitives/button"
import { gameActionStyles } from "@/game/ui/strings/actionStyles"
import { GameSoundToggle } from "@/game/ui/components/common/GameSoundToggle"
import { gameSoundEvents } from "@/game/ui/sound/gameSoundEventGenerator"
import { OrientationGuard } from "@/game/ui/components/common/OrientationGuard"
import { useDisclosure } from "@/ui/hooks/useDisclosure"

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

  const menu = useDisclosure()

  const readinessControl = readiness ? (
    <Button
      variant="outline"
      className={`min-h-11 px-4 text-sm font-black sm:min-h-12 sm:px-5 sm:text-base ${
        readiness === "ready" ? gameActionStyles.ready : ""
      }`}
      data-game-sound-suppress="true"
      onClick={handleReadiness}
      disabled={readinessDisabled}
    >
      {readiness === "ready" ? readinessLabel.ready : readinessLabel.waiting}
    </Button>
  ) : null

  const utilityControls = (
    <div
      id="game-header-controls"
      className={`${menu.open ? "flex" : "hidden"} absolute inset-x-4 top-full flex-wrap items-center justify-end gap-2 border-2 border-t-0 bg-background p-3 shadow-lg sm:static sm:flex sm:border-0 sm:p-0 sm:shadow-none`}
    >
      {readinessControl}
      <GameSoundToggle />
      {leaveLabel && onLeave && (
        <Button
          variant="outline"
          className={`min-h-11 ${gameActionStyles.cancel}`}
          onClick={onLeave}
        >
          {leaveLabel}
        </Button>
      )}
    </div>
  )

  return (
    <OrientationGuard>
      <main className="min-h-dvh bg-background text-foreground">
        <header className="sticky top-0 z-40 border-b-2 bg-background/95 px-4 py-3 backdrop-blur">
          <div className="relative mx-auto flex max-w-5xl items-start justify-between gap-2 sm:items-center sm:gap-3">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2 sm:gap-3">
              {!hideTitle && (
                <h1 className="text-lg font-bold sm:text-2xl">{title}</h1>
              )}
              {headerLeftStatus}
              {identityLabel && (
                <span className="min-w-0 truncate rounded-lg border px-2 py-2 text-xs font-bold sm:px-3 sm:text-sm">
                  Playing as: {identityLabel}
                </span>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-2 sm:gap-3">
              {headerStatus}
              {utilityControls}
              <AccessibilityToggle />
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="min-h-11 min-w-11 sm:hidden"
                aria-label={menu.open ? "Close game menu" : "Open game menu"}
                aria-expanded={menu.open}
                aria-controls="game-header-controls"
                onClick={menu.toggle}
              >
                {menu.open ? (
                  <X aria-hidden="true" />
                ) : (
                  <Menu aria-hidden="true" />
                )}
              </Button>
            </div>
          </div>
        </header>
        <div className="mx-auto max-w-5xl p-4 pb-[max(2rem,env(safe-area-inset-bottom))] sm:p-6">
          {children}
        </div>
      </main>
    </OrientationGuard>
  )
}
