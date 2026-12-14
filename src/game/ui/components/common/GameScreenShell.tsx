"use client"

import type { ReactNode } from "react"
import { AccessibilityToggle } from "@/ui/components/primitives/accessibility"
import { Button } from "@/ui/components/primitives/button"

export function GameScreenShell({
  title,

  headerStatus,
  readiness,
  onReadiness,
  readinessDisabled = false,
  readinessLabel = { ready: "READY!", waiting: "WAITING…" },
  children,
}: {
  title: string
  headerStatus?: ReactNode
  readiness?: "ready" | "waiting" | null
  readinessLabel?: { ready: string; waiting: string }
  onReadiness?: () => void
  readinessDisabled?: boolean
  children: ReactNode
}) {
  return (
    <main className="min-h-dvh bg-background text-foreground">
      <header className="sticky top-0 z-40 border-b-2 bg-background/95 px-4 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            {readiness && (
              <Button
                className="min-h-12 px-5 text-base font-black"
                onClick={onReadiness}
                disabled={readinessDisabled}
              >
                {readiness === "ready"
                  ? readinessLabel.ready
                  : readinessLabel.waiting}
              </Button>
            )}
            <h1 className="text-lg font-bold sm:text-2xl">{title}</h1>
          </div>
          <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-3">
            {headerStatus}
            <AccessibilityToggle />
          </div>
        </div>
      </header>
      <div className="mx-auto max-w-5xl p-4 pb-[max(2rem,env(safe-area-inset-bottom))] sm:p-6">
        {children}
      </div>
    </main>
  )
}
