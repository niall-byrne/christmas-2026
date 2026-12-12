"use client"

import type { ReactNode } from "react"
import { AccessibilityToggle } from "@/ui/components/primitives/accessibility"
import { Button } from "@/ui/components/primitives/button"

export function GameScreenShell({
  title,
  readiness,
  onReadiness,
  readinessDisabled = false,
  readinessLabel = { ready: "READY!", waiting: "WAITING…" },
  children,
}: {
  title: string
  readiness?: "ready" | "waiting" | null
  readinessLabel?: { ready: string; waiting: string }
  onReadiness?: () => void
  readinessDisabled?: boolean
  children: ReactNode
}) {
  return (
    <main className="min-h-dvh bg-background text-foreground">
      <header className="sticky top-0 z-40 border-b-2 bg-background/95 px-4 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
          <div className="flex items-center gap-3">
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
          <AccessibilityToggle />
        </div>
      </header>
      <div className="mx-auto max-w-5xl p-4 pb-[max(2rem,env(safe-area-inset-bottom))] sm:p-6">
        {children}
      </div>
    </main>
  )
}
