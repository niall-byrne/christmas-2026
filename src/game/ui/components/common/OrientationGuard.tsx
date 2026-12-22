"use client"

import { RotateCcw } from "lucide-react"
import type { ReactNode } from "react"
import { useMobileLandscape } from "@/game/ui/state/hooks/useMobileLandscape"

export function OrientationGuard({ children }: { children: ReactNode }) {
  const landscape = useMobileLandscape()

  return (
    <>
      {landscape && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-background p-8 text-center text-foreground"
          role="alert"
          aria-live="assertive"
        >
          <div className="max-w-sm rounded-xl border-2 p-8 shadow-xl">
            <RotateCcw aria-hidden="true" className="mx-auto mb-5 size-14" />
            <h1 className="text-2xl font-black">Please Rotate Your Screen</h1>
            <p className="mt-3 text-lg font-semibold">
              This game is designed to be played in portrait mode.
            </p>
          </div>
        </div>
      )}
      <div inert={landscape || undefined} aria-hidden={landscape || undefined}>
        {children}
      </div>
    </>
  )
}
