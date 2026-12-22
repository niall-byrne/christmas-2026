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
  menuActions,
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
  menuActions?: ReactNode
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
      className={`${menu.open ? "flex" : "hidden"} mt-3 w-full basis-full flex-wrap items-center gap-3 border-y-2 py-3 sm:mt-0 sm:flex sm:w-auto sm:basis-auto sm:border-0 sm:py-0`}
    >
      {menuActions}
      <GameSoundToggle />
      <AccessibilityToggle />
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
          <div className="relative mx-auto flex max-w-5xl flex-wrap items-start justify-between gap-2 sm:items-center sm:gap-3">
            <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
              {!hideTitle && (
                <h1 className="text-lg font-bold sm:text-2xl">{title}</h1>
              )}
              {identityLabel && (
                <span className="max-w-full truncate text-xs font-bold sm:text-sm">
                  Playing as: {identityLabel}
                </span>
              )}
              {headerLeftStatus}
            </div>

            <div className="flex shrink-0 items-center gap-2 sm:gap-3">
              {headerStatus}
              {readinessControl}
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="min-h-14 min-w-14 border-2 sm:hidden"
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
            {utilityControls}
          </div>
        </header>
        <div className="mx-auto max-w-5xl p-4 pb-[max(2rem,env(safe-area-inset-bottom))] sm:p-6">
          {children}
        </div>
      </main>
    </OrientationGuard>
  )
}
