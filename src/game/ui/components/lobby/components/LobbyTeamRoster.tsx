"use client"

import type { TeamState } from "@/contracts/game/api/data/team"
import type { LobbyDisplayPlayer } from "@/game/ui/state/lobbyPlayers"
import { Button } from "@/ui/components/primitives/button"
import { GamePlayerButton } from "@/game/ui/components/common/GamePlayerButton"
import { GamePlayerReadinessBadge } from "@/game/ui/components/common/GamePlayerReadinessBadge"
import { lobbyCopy, lobbyTeamColorName } from "@/game/ui/strings/lobby"
import { gameActionStyles } from "@/game/ui/strings/actionStyles"

export function LobbyTeamRoster({
  team,
  players,
  identity,
  onBack,
  onPlayer,
  onLeave,
}: {
  team: TeamState
  players: LobbyDisplayPlayer[]
  identity: { playerId: string } | null
  onBack: () => void
  onPlayer: (id: string) => void
  onLeave: () => void
}) {
  const isMember = players.some(
    (player) => player.playerId === identity?.playerId
  )
  return (
    <section className="rounded-xl border-2 p-4">
      <div className="flex items-center justify-between gap-3">
        <Button variant="outline" className="min-h-12" onClick={onBack}>
          ← {lobbyCopy.teamBack}
        </Button>
        {isMember && (
          <Button
            variant="outline"
            className={`min-h-12 ${gameActionStyles.cancel}`}
            onClick={onLeave}
          >
            {lobbyCopy.teamLeave}
          </Button>
        )}
      </div>
      <h2 className="mt-5 text-2xl font-bold">{team.name}</h2>
      <p className="mt-1 flex items-center gap-2 font-semibold">
        <span
          aria-hidden="true"
          className="size-4 rounded-full border-2 border-zinc-950"
          style={{ backgroundColor: team.color }}
        />
        Team color: {lobbyTeamColorName(team.color)}
      </p>
      <div className="mt-4 grid gap-3">
        {[0, 1].map((index) => {
          const player = players[index]
          return player ? (
            <GamePlayerButton
              key={player.playerId}
              name={player.name}
              identityLabel={
                player.playerId === identity?.playerId
                  ? lobbyCopy.localIdentity
                  : undefined
              }
              actionLabel={lobbyCopy.playerDetailsAction}
              size="comfortable"
              status={
                <GamePlayerReadinessBadge
                  ready={player.ready}
                  readyLabel={lobbyCopy.teamReady}
                  waitingLabel={lobbyCopy.teamWaiting}
                />
              }
              onClick={() => onPlayer(player.playerId)}
            />
          ) : (
            <div
              key={`open-${index}`}
              className="min-h-12 rounded-lg border border-dashed px-3 py-3 font-bold"
            >
              {lobbyCopy.teamOpenSlot}
            </div>
          )
        })}
      </div>
    </section>
  )
}
