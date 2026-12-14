"use client"

import type { TeamState } from "@/contracts/game/api/data/team"
import type { LobbyDisplayPlayer } from "@/game/ui/state/lobbyPlayers"
import { Button } from "@/ui/components/primitives/button"
import { LobbyPlayerSlot } from "@/game/ui/components/lobby/components/LobbyPlayerSlot"
import { LobbyTeamHeading } from "@/game/ui/components/lobby/components/LobbyTeamHeading"
import { lobbyCopy } from "@/game/ui/strings/lobby"

export function LobbyTeamCard({
  team,
  players,
  localPlayerId,
  joinDisabled,
  localTeamId,
  onOpen,
  onPlayer,
  onJoin,
}: {
  team: TeamState
  players: LobbyDisplayPlayer[]
  localPlayerId: string | undefined
  joinDisabled: boolean
  localTeamId?: string | null
  onOpen: () => void
  onPlayer: (playerId: string) => void
  onJoin: () => void
}) {
  const openSlot = players.length < 2
  return (
    <article
      className="rounded-xl border-2 bg-card p-4"
      style={{
        borderInlineStartColor: team.color,
        borderInlineStartWidth: "0.5rem",
      }}
    >
      <LobbyTeamHeading team={team} onOpen={onOpen} />
      <div className="mt-3 grid gap-2">
        <LobbyPlayerSlot
          player={players[0]}
          localPlayerId={localPlayerId}
          onOpen={() => {
            const player = players[0]
            if (player) onPlayer(player.playerId)
          }}
        />
        <LobbyPlayerSlot
          player={players[1]}
          localPlayerId={localPlayerId}
          onOpen={() => {
            const player = players[1]
            if (player) onPlayer(player.playerId)
          }}
        />
      </div>
      {openSlot && !localTeamId && (
        <Button
          className="mt-3 min-h-12 w-full"
          onClick={onJoin}
          disabled={joinDisabled}
        >
          {lobbyCopy.teamJoin}
        </Button>
      )}
    </article>
  )
}
