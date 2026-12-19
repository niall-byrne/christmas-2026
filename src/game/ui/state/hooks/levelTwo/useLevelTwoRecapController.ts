"use client"

import type { GameReadResponse } from "@/contracts/game/api/data/game"
import type { LobbyIdentity } from "@/game/ui/state/hooks/lobby/useLobbyController"

export function useLevelTwoRecapController({
  snapshot,
  identity,
}: {
  snapshot: GameReadResponse
  identity: LobbyIdentity
}) {
  const levelTwo = snapshot.levels[2]
  const team = identity.teamId
    ? snapshot.teams.find((entry) => entry.teamId === identity.teamId)
    : null
  const teamState = identity.teamId
    ? levelTwo?.teamsById[identity.teamId]
    : null
  const teamPlayers = snapshot.players.filter(
    (player) => player.teamId === identity.teamId
  )

  return { team, teamState, teamPlayers }
}
