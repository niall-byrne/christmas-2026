"use client"

import type { LobbyIdentity } from "@/game/ui/state/hooks/lobby/useLobbyController"
import type { GameReadResponse } from "@/contracts/game/api/data/game"
import { GameOverScreen } from "@/game/ui/components/levelThree/screens/GameOverScreen"

export function LevelThreeExperience({
  gameId,
  snapshot,
  identity,
}: {
  gameId: string
  snapshot: GameReadResponse
  identity: LobbyIdentity | null
}) {
  return (
    <GameOverScreen
      gameId={gameId}
      snapshot={snapshot}
      hasPlayerIdentity={Boolean(identity)}
      identityLabel={identity?.name}
    />
  )
}
