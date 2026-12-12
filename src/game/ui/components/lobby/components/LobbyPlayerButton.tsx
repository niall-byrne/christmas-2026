"use client"

import type {
  PlayerState,
  PlayerUnassignedState,
} from "@/contracts/game/api/data/player"
import { GamePlayerButton } from "@/game/ui/components/common/GamePlayerButton"
import { lobbyCopy } from "@/game/ui/strings/lobby"

export function LobbyPlayerButton({
  player,
  isLocal,
  onOpen,
}: {
  player: PlayerState | PlayerUnassignedState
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
