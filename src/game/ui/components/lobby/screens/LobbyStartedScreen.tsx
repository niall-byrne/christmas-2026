"use client"

import { GameScreenShell } from "@/game/ui/components/common/GameScreenShell"
import { lobbyCopy } from "@/game/ui/strings/lobby"

export function LobbyStartedScreen() {
  return (
    <GameScreenShell title={lobbyCopy.title}>
      <section className="rounded-xl border-2 p-6 text-center">
        <h2 className="text-2xl font-bold">{lobbyCopy.gameStarted}</h2>
        <p className="mt-3">{lobbyCopy.gameStartedDescription}</p>
      </section>
    </GameScreenShell>
  )
}
