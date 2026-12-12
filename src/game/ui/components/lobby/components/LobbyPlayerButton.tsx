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
