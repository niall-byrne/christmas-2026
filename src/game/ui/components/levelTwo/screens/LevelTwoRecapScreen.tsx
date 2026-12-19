"use client"

import type { GameReadResponse } from "@/contracts/game/api/data/game"
import type { LobbyIdentity } from "@/game/ui/state/hooks/lobby/useLobbyController"
import { LevelRecapScreen } from "@/game/ui/components/common/levels/LevelRecapScreen"
import { useLevelTwoRecapController } from "@/game/ui/state/hooks/levelTwo/useLevelTwoRecapController"

export function LevelTwoRecapScreen({
  snapshot,
  identity,
  inFlight,
  mutationError,
  onDone,
}: {
  snapshot: GameReadResponse
  identity: LobbyIdentity
  inFlight: boolean
  mutationError: string | null
  onDone: () => void
}) {
  const { team, teamState, teamPlayers } = useLevelTwoRecapController({
    snapshot,
    identity,
  })

  const playerRows = (
    <ul className="divide-y-2">
      {teamPlayers.map((player) => {
        const role =
          teamState?.planterPlayerId === player.playerId
            ? "Planter"
            : teamState?.decoratorPlayerId === player.playerId
              ? "Decorator"
              : "No role"
        return (
          <li
            key={player.playerId}
            className="flex items-center justify-between gap-3 px-4 py-3"
          >
            <span className="font-bold">
              {player.name}
              {player.playerId === identity.playerId ? " (You)" : ""}
            </span>
            <span className="font-black">{role}</span>
          </li>
        )
      })}
    </ul>
  )

  return (
    <LevelRecapScreen
      title="Level 2 — Christmas Tree Decorating"
      recapTitle="Tree Decorating Recap"
      teamScoreLabel="Team Score"
      teamScore={team?.score ?? 0}
      statusItems={
        <>
          <p className="font-semibold">
            Level Two points: {teamState?.levelTwoPoints ?? 0}
          </p>
          <p className="font-semibold">
            Hung ornaments: {teamState?.hungOrnaments.length ?? 0}
          </p>
        </>
      }
      playerRowsTitle="Team Roles"
      playerRows={playerRows}
      doneLabel="Continue to Final Scores"
      workingLabel="Advancing..."
      inFlight={inFlight}
      mutationError={mutationError}
      onDone={onDone}
    />
  )
}
