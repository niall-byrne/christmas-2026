"use client"

import { GameConfirmationDialog } from "@/game/ui/components/common/GameConfirmationDialog"
import { LobbyMutationError } from "@/game/ui/components/lobby/components/LobbyMutationError"
import { lobbyCopy } from "@/game/ui/strings/lobby"

export function LobbyRemovalVoteDialog({
  action,
  mutationError,
  inFlight,
  onClose,
  onConfirm,
}: {
  action: "approve" | "retract"
  mutationError: string | null
  inFlight: boolean
  onClose: () => void
  onConfirm: () => void
}) {
  const isApproval = action === "approve"

  return (
    <GameConfirmationDialog
      title={
        isApproval
          ? lobbyCopy.removalStartConfirmTitle
          : lobbyCopy.removalRetractConfirmTitle
      }
      confirmLabel={
        inFlight
          ? lobbyCopy.inFlight
          : isApproval
            ? lobbyCopy.removalConfirmAction
            : lobbyCopy.removalRetractAction
      }
      cancelLabel={lobbyCopy.teamCancel}
      confirmVariant={isApproval ? "destructive" : "default"}
      inFlight={inFlight}
      error={
        mutationError ? (
          <LobbyMutationError message={mutationError} announce={false} />
        ) : null
      }
      onClose={onClose}
      onConfirm={onConfirm}
    >
      <p>
        {isApproval
          ? lobbyCopy.removalStartConfirmBody
          : lobbyCopy.removalRetractConfirmBody}
      </p>
    </GameConfirmationDialog>
  )
}
