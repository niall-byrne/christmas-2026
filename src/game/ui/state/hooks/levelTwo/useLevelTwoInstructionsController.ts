"use client"

import type { GameReadResponse } from "@/contracts/game/api/data/game"
import type { LobbyIdentity } from "@/game/ui/state/hooks/lobby/useLobbyController"
import {
  LEVEL_TWO_TUNING,
  type LevelTwoSnapshot,
} from "@/contracts/game/api/data/levelTwo"
import { useCountdownTimer } from "@/game/ui/state/hooks/useCountdownTimer"

export function useLevelTwoInstructionsController({
  snapshot,
  identity,
  levelTwo,
  serverOffsetMs,
}: {
  snapshot: GameReadResponse
  identity: LobbyIdentity
  levelTwo: LevelTwoSnapshot | undefined
  serverOffsetMs: number
}) {
  const teamState = identity.teamId
    ? levelTwo?.teamsById[identity.teamId]
    : null
  const teamPlayers = snapshot.players.filter(
    (player) => player.teamId === identity.teamId
  )
  const planterName =
    teamPlayers.find((player) => player.playerId === teamState?.planterPlayerId)
      ?.name ?? null
  const decoratorName =
    teamPlayers.find(
      (player) => player.playerId === teamState?.decoratorPlayerId
    )?.name ?? null
  const rolesReady =
    Object.values(levelTwo?.teamsById ?? {}).length > 0 &&
    Object.values(levelTwo?.teamsById ?? {}).every(
      (team) => team.planterPlayerId !== null && team.decoratorPlayerId !== null
    )
  const countdownEndsAt =
    levelTwo?.roundStatus === "level_countdown" ? levelTwo.roundEndsAt : null
  const countdown = useCountdownTimer(
    countdownEndsAt != null,
    LEVEL_TWO_TUNING.countdownDurationMs / 1000,
    countdownEndsAt,
    serverOffsetMs,
    snapshot.game.gameId
  )

  return {
    teamState,
    planterName,
    decoratorName,
    rolesReady,
    countdownEndsAt,
    countdown,
  }
}
