"use client"

import { GameConfirmationDialog } from "@/game/ui/components/common/GameConfirmationDialog"
import { LobbyMutationError } from "@/game/ui/components/lobby/components/LobbyMutationError"
import { lobbyCopy } from "@/game/ui/strings/lobby"

export function LobbyLeaveGameDialog({
  mutationError,
  inFlight,
  onClose,
  onConfirm,
}: {
  mutationError: string | null
  inFlight: boolean
  onClose: () => void
  onConfirm: () => void
}) {
  return (
    <GameConfirmationDialog
      title={lobbyCopy.leaveGameConfirmTitle}
      confirmLabel={
        inFlight ? lobbyCopy.inFlight : lobbyCopy.leaveGameConfirmAction
      }
      cancelLabel={lobbyCopy.teamCancel}
      confirmVariant="destructive"
      inFlight={inFlight}
      error={
        mutationError ? (
          <LobbyMutationError message={mutationError} announce={false} />
        ) : null
      }
      onClose={onClose}
      onConfirm={onConfirm}
    >
      <p>{lobbyCopy.leaveGameConfirmBody}</p>
    </GameConfirmationDialog>
  )
}
