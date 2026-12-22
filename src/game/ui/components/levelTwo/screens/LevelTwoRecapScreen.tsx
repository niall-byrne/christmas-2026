"use client"

import type { GameReadResponse } from "@/contracts/game/api/data/game"
import type { LobbyIdentity } from "@/game/ui/state/hooks/lobby/useLobbyController"
import { LevelRecapScreen } from "@/game/ui/components/common/levels/LevelRecapScreen"
import { useLevelTwoRecapController } from "@/game/ui/state/hooks/levelTwo/useLevelTwoRecapController"
import { levelTwoCopy } from "@/game/ui/strings/levelTwo"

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
            ? levelTwoCopy.planterRole
            : teamState?.decoratorPlayerId === player.playerId
              ? levelTwoCopy.decoratorRole
              : levelTwoCopy.noRole
        return (
          <li
            key={player.playerId}
            className="flex items-center justify-between gap-3 px-4 py-3"
          >
            <span className="font-bold">
              {player.name}
              {player.playerId === identity.playerId
                ? levelTwoCopy.youLabel
                : ""}
            </span>
            <span className="font-black">{role}</span>
          </li>
        )
      })}
    </ul>
  )

  return (
    <LevelRecapScreen
      identityLabel={identity.name}
      title={levelTwoCopy.title}
      recapTitle={levelTwoCopy.recapTitle}
      teamScoreLabel={levelTwoCopy.teamScore}
      teamScore={team?.score ?? 0}
      statusItems={
        <>
          <p className="font-semibold">
            {levelTwoCopy.levelTwoPoints(teamState?.levelTwoPoints ?? 0)}
          </p>
          <p className="font-semibold">
            {levelTwoCopy.hungOrnaments(teamState?.hungOrnaments.length ?? 0)}
          </p>
        </>
      }
      playerRowsTitle={levelTwoCopy.teamRoles}
      playerRows={playerRows}
      doneLabel={levelTwoCopy.continueToFinalScores}
      workingLabel={levelTwoCopy.advancing}
      inFlight={inFlight}
      mutationError={mutationError}
      onDone={onDone}
    />
  )
}
