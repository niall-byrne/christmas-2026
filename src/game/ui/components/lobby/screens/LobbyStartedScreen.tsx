"use client"

import { GameScreenShell } from "@/game/ui/components/common/GameScreenShell"
import { GameMessageToastStack } from "@/game/ui/components/messages/GameMessageToastStack"
import { lobbyCopy } from "@/game/ui/strings/lobby"

export function LobbyStartedScreen({ gameId }: { gameId: string }) {
  return (
    <GameScreenShell title={lobbyCopy.title}>
      <section className="rounded-xl border-2 p-6 text-center">
        <h2 className="text-2xl font-bold">{lobbyCopy.gameStarted}</h2>
        <p className="mt-3">{lobbyCopy.gameStartedDescription}</p>
      </section>
      <GameMessageToastStack gameId={gameId} />
    </GameScreenShell>
  )
}
