"use client"

import { GamePlayerButton } from "@/game/ui/components/common/GamePlayerButton"
import { GamePlayerReadinessBadge } from "@/game/ui/components/common/GamePlayerReadinessBadge"
import { lobbyCopy } from "@/game/ui/strings/lobby"
import type { LobbyDisplayPlayer } from "@/game/ui/state/lobbyPlayers"

export function LobbyPlayerSlot({
  player,
  localPlayerId,
  onOpen,
}: {
  player: LobbyDisplayPlayer | undefined
  localPlayerId: string | undefined
  onOpen: () => void
}) {
  if (!player) {
    return (
      <div className="min-h-12 rounded-lg border border-dashed px-3 py-3 font-bold">
        {lobbyCopy.teamOpenSlot}
      </div>
    )
  }

  return (
    <GamePlayerButton
      name={player.name}
      identityLabel={
        player.playerId === localPlayerId ? lobbyCopy.localIdentity : undefined
      }
      actionLabel={lobbyCopy.playerDetailsAction}
      size="comfortable"
      status={
        <GamePlayerReadinessBadge
          ready={player.ready}
          readyLabel={lobbyCopy.teamReady}
          waitingLabel={lobbyCopy.teamWaiting}
        />
      }
      onClick={onOpen}
    />
  )
}
