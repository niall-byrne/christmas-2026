"use client"

import type { TeamState } from "@/contracts/game/api/data/team"
import type { LobbyDisplayPlayer } from "@/game/ui/state/lobbyPlayers"
import type { LobbyIdentity } from "@/game/ui/state/hooks/lobby/useLobbyController"
import { GameScreenShell } from "@/game/ui/components/common/GameScreenShell"
import { LobbyLeaveTeamDialog } from "@/game/ui/components/lobby/dialogs/LobbyLeaveTeamDialog"
import { LobbyTeamRoster } from "@/game/ui/components/lobby/components/LobbyTeamRoster"
import { LobbyQrInvitation } from "@/game/ui/components/lobby/dialogs/LobbyQrInvitationDialog"

export function LobbyTeamScreen({
  team,
  players,
  identity,
  confirmLeave,
  inFlight,
  mutationError,
  onBack,
  onPlayer,
  onOpenLeave,
  onCloseLeave,
  onConfirmLeave,
  gameId,
  password,
}: {
  team: TeamState
  players: LobbyDisplayPlayer[]
  identity: LobbyIdentity | null
  confirmLeave: boolean
  inFlight: boolean
  mutationError: string | null
  onBack: () => void
  onPlayer: (playerId: string) => void
  onOpenLeave: () => void
  onCloseLeave: () => void
  onConfirmLeave: () => void
  gameId?: string
  password?: string
}) {
  return (
    <GameScreenShell
      title={team.name}
      identityLabel={identity?.name}
      menuActions={
        gameId && password?.trim() ? (
          <LobbyQrInvitation gameId={gameId} password={password} />
        ) : null
      }
    >
      <LobbyTeamRoster
        team={team}
        players={players}
        identity={identity}
        onBack={onBack}
        onPlayer={onPlayer}
        onLeave={onOpenLeave}
      />
      {confirmLeave && (
        <LobbyLeaveTeamDialog
          mutationError={mutationError}
          inFlight={inFlight}
          onClose={onCloseLeave}
          onConfirm={onConfirmLeave}
        />
      )}
    </GameScreenShell>
  )
}
