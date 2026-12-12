"use client"

import { GameMessageComposer } from "@/game/ui/components/messages/GameMessageComposer"
import { GameMessageToastStack } from "@/game/ui/components/messages/GameMessageToastStack"

export function GameMessagingPanel({
  gameId,
  hasPlayerIdentity,
}: {
  gameId: string
  hasPlayerIdentity: boolean
}) {
  if (!hasPlayerIdentity) return null

  return (
    <section className="mt-6">
      <GameMessageComposer gameId={gameId} hasPlayerIdentity />
      <GameMessageToastStack gameId={gameId} />
    </section>
  )
}
