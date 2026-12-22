"use client"

import type { GameReadResponse } from "@/contracts/game/api/data/game"
import type { LobbyIdentity } from "@/game/ui/state/hooks/lobby/useLobbyController"
import { LevelRecapScreen } from "@/game/ui/components/common/levels/LevelRecapScreen"
import { levelOneCopy } from "@/game/ui/strings/levelOne"

export function LevelOneRecapScreen({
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
  const levelOne = snapshot.levels[1]
  const team = identity.teamId
    ? snapshot.teams.find((entry) => entry.teamId === identity.teamId)
    : null
  const teamPlayers = snapshot.players.filter(
    (player) => player.teamId === identity.teamId
  )
  const passedAny = identity.teamId
    ? levelOne?.passedAnyByTeamId[identity.teamId]
    : false
  const bonusAwarded = identity.teamId
    ? levelOne?.completionBonusAwardedByTeamId[identity.teamId]
    : false

  const playerRows = (
    <ul className="divide-y-2">
      {teamPlayers.map((player) => (
        <li
          key={player.playerId}
          className="flex items-center justify-between gap-3 px-4 py-3"
        >
          <span className="font-bold">
            {player.name}
            {player.playerId === identity.playerId
              ? levelOneCopy.localIdentityLabel(levelOneCopy.localIdentity)
              : ""}
          </span>
          <span className="font-black">
            {levelOneCopy.solvedCount(
              levelOne?.players[player.playerId]?.answeredLyricIds.length ?? 0
            )}
          </span>
        </li>
      ))}
    </ul>
  )

  return (
    <LevelRecapScreen
      identityLabel={identity.name}
      title={levelOneCopy.title}
      recapTitle={levelOneCopy.recapTitle}
      teamScoreLabel={levelOneCopy.teamScore}
      teamScore={team?.score ?? 0}
      statusItems={
        <>
          <p className="font-semibold">
            {passedAny ? levelOneCopy.passedStatus : levelOneCopy.noPassStatus}
          </p>
          <p className="font-semibold">
            {bonusAwarded
              ? levelOneCopy.bonusAwarded
              : levelOneCopy.bonusNotAwarded}
          </p>
        </>
      }
      playerRowsTitle={levelOneCopy.recapPlayersTitle}
      playerRows={playerRows}
      doneLabel={levelOneCopy.recapDone}
      workingLabel={levelOneCopy.advancing}
      inFlight={inFlight}
      mutationError={mutationError}
      onDone={onDone}
    />
  )
}
