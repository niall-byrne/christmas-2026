"use client"

import { GameScreenShell } from "@/game/ui/components/common/GameScreenShell"
import { LobbyClaimOptions } from "@/game/ui/components/lobby/components/LobbyClaimOptions"
import { lobbyCopy } from "@/game/ui/strings/lobby"

export function LobbyClaimScreen({
  names,
  error,
  inFlight,
  onClaim,
}: {
  names: string[]
  error: string | null
  inFlight: boolean
  onClaim: (name: string) => void
}) {
  return (
    <GameScreenShell title={lobbyCopy.title}>
      <LobbyClaimOptions
        names={names}
        onClaim={onClaim}
        error={error}
        inFlight={inFlight}
      />
    </GameScreenShell>
  )
}
