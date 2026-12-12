"use client"

import { Button } from "@/ui/components/primitives/button"
import { GameScreenShell } from "@/game/ui/components/common/GameScreenShell"
import { lobbyCopy } from "@/game/ui/strings/lobby"

export function LobbyUnavailableScreen({ onRetry }: { onRetry: () => void }) {
  return (
    <GameScreenShell title={lobbyCopy.title}>
      <section className="rounded-xl border-2 p-5">
        <p className="font-bold">{lobbyCopy.unavailable}</p>
        <Button className="mt-4 min-h-12" onClick={onRetry}>
          {lobbyCopy.retry}
        </Button>
      </section>
    </GameScreenShell>
  )
}
