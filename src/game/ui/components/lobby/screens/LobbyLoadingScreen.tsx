"use client"

import { GameScreenShell } from "@/game/ui/components/common/GameScreenShell"
import { lobbyCopy } from "@/game/ui/strings/lobby"

export function LobbyLoadingScreen() {
  return (
    <GameScreenShell title={lobbyCopy.title}>
      <p role="status" className="rounded-lg border p-4 font-semibold">
        {lobbyCopy.loading}
      </p>
    </GameScreenShell>
  )
}
