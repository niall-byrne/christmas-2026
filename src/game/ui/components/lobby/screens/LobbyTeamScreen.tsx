"use client"

import type { TeamState } from "@/contracts/game/api/data/team"
import type { LobbyIdentity } from "@/game/ui/state/hooks/lobby/useLobbyController"
import { GameScreenShell } from "@/game/ui/components/common/GameScreenShell"
import { LobbyLeaveTeamDialog } from "@/game/ui/components/lobby/dialogs/LobbyLeaveTeamDialog"
import { LobbyTeamRoster } from "@/game/ui/components/lobby/components/LobbyTeamRoster"

export function LobbyTeamScreen({
  team,
  identity,
  confirmLeave,
  inFlight,
  mutationError,
  onBack,
  onPlayer,
  onOpenLeave,
  onCloseLeave,
  onConfirmLeave,
}: {
  team: TeamState
  identity: LobbyIdentity | null
  confirmLeave: boolean
  inFlight: boolean
  mutationError: string | null
  onBack: () => void
  onPlayer: (playerId: string) => void
  onOpenLeave: () => void
  onCloseLeave: () => void
  onConfirmLeave: () => void
}) {
  return (
    <GameScreenShell title={team.name}>
      <LobbyTeamRoster
        team={team}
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
