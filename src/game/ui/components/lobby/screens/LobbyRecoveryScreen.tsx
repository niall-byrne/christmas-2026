"use client"

import { Button } from "@/ui/components/primitives/button"
import { GameScreenShell } from "@/game/ui/components/common/GameScreenShell"
import { lobbyCopy } from "@/game/ui/strings/lobby"

export function LobbyRecoveryScreen({
  inFlight,
  onRetry,
}: {
  inFlight: boolean
  onRetry: () => void
}) {
  return (
    <GameScreenShell title={lobbyCopy.title}>
      <section className="rounded-xl border-2 p-5">
        <p role="alert" className="font-bold">
          {lobbyCopy.syncing}
        </p>
        <Button className="mt-4 min-h-12" disabled={inFlight} onClick={onRetry}>
          {inFlight ? lobbyCopy.inFlight : lobbyCopy.retry}
        </Button>
      </section>
    </GameScreenShell>
  )
}
