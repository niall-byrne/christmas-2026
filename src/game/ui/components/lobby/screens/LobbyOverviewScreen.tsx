"use client"

import type { GameReadResponse } from "@/contracts/game/api/data/game"
import type { LobbyIdentity } from "@/game/ui/state/hooks/lobby/useLobbyController"
import { GameMessagingPanel } from "@/game/ui/components/common/GameMessagingPanel"
import { Button } from "@/ui/components/primitives/button"
import { LobbyClaimOptions } from "@/game/ui/components/lobby/components/LobbyClaimOptions"
import { LobbyPlayerButton } from "@/game/ui/components/lobby/components/LobbyPlayerButton"
import { LobbyTeamCard } from "@/game/ui/components/lobby/components/LobbyTeamCard"
import { lobbyCopy } from "@/game/ui/strings/lobby"
import { getLobbyDisplayPlayers } from "@/game/ui/state/lobbyPlayers"

export type LobbyOverviewScreenProps = {
  gameId: string
  snapshot: GameReadResponse
  identity: LobbyIdentity | null
  availableNames: string[]
  canClaimName: boolean
  mutationError: string | null
  inFlight: boolean
  countdown: number | null
  countdownAnnouncement: string
  onCreateTeam: () => void
  onSelectTeam: (teamId: string) => void
  onSelectPlayer: (playerId: string) => void
  onJoinTeam: (teamId: string) => void
  onClaim: (name: string) => void
}

export function LobbyOverviewScreen({
  gameId,
  snapshot,
  identity,
  availableNames,
  canClaimName,
  mutationError,
  inFlight,
  onCreateTeam,
  onSelectTeam,
  onSelectPlayer,
  onJoinTeam,
  onClaim,
}: LobbyOverviewScreenProps) {
  const displayPlayers = getLobbyDisplayPlayers(snapshot)
  return (
    <>
      {mutationError && (
        <p
          role="alert"
          className="mb-4 font-bold text-red-800 dark:text-red-200"
        >
          {mutationError}
        </p>
      )}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div>
          <section aria-labelledby="teams-heading">
            <div className="flex items-center justify-between gap-3">
              <h2 id="teams-heading" className="text-xl font-bold">
                {lobbyCopy.teamsTitle}
              </h2>
              {snapshot.teams.length < 6 && (
                <Button className="min-h-12" onClick={onCreateTeam}>
                  + {lobbyCopy.teamCreate}
                </Button>
              )}
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {snapshot.teams.map((team) => (
                <LobbyTeamCard
                  key={team.teamId}
                  team={team}
                  players={displayPlayers.filter(
                    (player) => player.teamId === team.teamId
                  )}
                  localPlayerId={identity?.playerId}
                  joinDisabled={inFlight}
                  localTeamId={identity?.teamId}
                  onOpen={() => onSelectTeam(team.teamId)}
                  onPlayer={onSelectPlayer}
                  onJoin={() => onJoinTeam(team.teamId)}
                />
              ))}
            </div>
          </section>
          <section className="mt-6" aria-labelledby="unassigned-heading">
            <h2 id="unassigned-heading" className="text-xl font-bold">
              {lobbyCopy.unassignedTitle}
            </h2>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {displayPlayers.every((player) => player.teamId !== null) ? (
                <p className="text-sm font-semibold">
                  {lobbyCopy.unassignedEmpty}
                </p>
              ) : (
                displayPlayers
                  .filter((player) => player.teamId === null)
                  .map((player) => (
                    <LobbyPlayerButton
                      key={player.playerId}
                      player={player}
                      isLocal={player.playerId === identity?.playerId}
                      onOpen={() => onSelectPlayer(player.playerId)}
                    />
                  ))
              )}
            </div>
          </section>
        </div>
        {!identity && availableNames.length > 0 && canClaimName && (
          <aside className="rounded-xl border-2 p-4">
            <LobbyClaimOptions
              names={availableNames}
              onClaim={onClaim}
              error={mutationError}
              inFlight={inFlight}
            />
          </aside>
        )}
      </div>
      {identity && <GameMessagingPanel gameId={gameId} hasPlayerIdentity />}
    </>
  )
}
