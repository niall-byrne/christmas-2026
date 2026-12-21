"use client"

import type { FormEvent } from "react"
import { GameScreenShell } from "@/game/ui/components/common/GameScreenShell"
import { LobbyCreateTeamDialog } from "@/game/ui/components/lobby/dialogs/LobbyCreateTeamDialog"
import { LobbyLeaveGameDialog } from "@/game/ui/components/lobby/dialogs/LobbyLeaveGameDialog"
import { LobbyWaitingDialog } from "@/game/ui/components/lobby/dialogs/LobbyWaitingDialog"
import { LobbyQrInvitation } from "@/game/ui/components/lobby/dialogs/LobbyQrInvitationDialog"
import {
  LobbyOverviewScreen,
  type LobbyOverviewScreenProps,
} from "@/game/ui/components/lobby/screens/LobbyOverviewScreen"
import { lobbyCopy } from "@/game/ui/strings/lobby"

export function LobbyReadyScreen({
  overview,
  readiness,
  inFlight,
  mutationError,
  waitingOpen,
  createTeamOpen,
  leaveGameOpen,
  password,
  teamName,
  teamColor,
  onReadiness,
  onCloseWaiting,
  onClearReadiness,
  onCloseCreateTeam,
  onTeamNameChange,
  onTeamColorChange,
  onSubmitCreateTeam,
  onOpenLeaveGame,
  onCloseLeaveGame,
  onConfirmLeaveGame,
}: {
  overview: LobbyOverviewScreenProps
  readiness: "ready" | "waiting" | null
  inFlight: boolean
  mutationError: string | null
  waitingOpen: boolean
  createTeamOpen: boolean
  leaveGameOpen: boolean
  password: string
  teamName: string
  teamColor: string
  onReadiness: () => void
  onCloseWaiting: () => void
  onClearReadiness: () => void
  onCloseCreateTeam: () => void
  onTeamNameChange: (name: string) => void
  onTeamColorChange: (color: string) => void
  onSubmitCreateTeam: (event: FormEvent) => void
  onOpenLeaveGame: () => void
  onCloseLeaveGame: () => void
  onConfirmLeaveGame: () => void
}) {
  return (
    <GameScreenShell
      title={lobbyCopy.title}
      readiness={readiness}
      readinessDisabled={inFlight}
      onReadiness={onReadiness}
      readinessLabel={{ ready: lobbyCopy.ready, waiting: lobbyCopy.waiting }}
      identityLabel={overview.identity?.name}
      headerStatus={
        password.trim() ? (
          <LobbyQrInvitation gameId={overview.gameId} password={password} />
        ) : null
      }
      leaveLabel={lobbyCopy.leaveGame}
      onLeave={onOpenLeaveGame}
    >
      <LobbyOverviewScreen {...overview} />
      {waitingOpen && (
        <LobbyWaitingDialog
          mutationError={mutationError}
          inFlight={inFlight}
          onClose={onCloseWaiting}
          onClearReadiness={onClearReadiness}
          countdown={overview.countdown}
          countdownAnnouncement={overview.countdownAnnouncement}
        />
      )}
      {createTeamOpen && (
        <LobbyCreateTeamDialog
          teamName={teamName}
          teamColor={teamColor}
          mutationError={mutationError}
          inFlight={inFlight}
          onClose={onCloseCreateTeam}
          onTeamNameChange={onTeamNameChange}
          onTeamColorChange={onTeamColorChange}
          onSubmit={onSubmitCreateTeam}
        />
      )}
      {leaveGameOpen && (
        <LobbyLeaveGameDialog
          mutationError={mutationError}
          inFlight={inFlight}
          onClose={onCloseLeaveGame}
          onConfirm={onConfirmLeaveGame}
        />
      )}
    </GameScreenShell>
  )
}
