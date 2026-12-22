"use client"

import { GamePlayerButton } from "@/game/ui/components/common/GamePlayerButton"
import { lobbyCopy } from "@/game/ui/strings/lobby"
import type { LobbyDisplayPlayer } from "@/game/ui/state/lobbyPlayers"

export function LobbyPlayerButton({
  player,
  isLocal,
  onOpen,
}: {
  player: LobbyDisplayPlayer
  isLocal: boolean
  onOpen: () => void
}) {
  if (!player.claimed) {
    return (
      <div className="flex min-h-12 w-full items-center justify-between rounded-lg border-2 px-3 py-2">
        <span className="font-bold">{player.name}</span>
        <span className="text-sm font-semibold">{lobbyCopy.unclaimed}</span>
      </div>
    )
  }

  return (
    <GamePlayerButton
      name={player.name}
      identityLabel={isLocal ? lobbyCopy.localIdentity : undefined}
      status={player.ready ? lobbyCopy.teamReady : lobbyCopy.teamWaiting}
      actionLabel={lobbyCopy.playerDetailsAction}
      onClick={onOpen}
    />
  )
}
