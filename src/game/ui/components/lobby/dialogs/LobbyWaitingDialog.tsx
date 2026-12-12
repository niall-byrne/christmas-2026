"use client"

import { Button } from "@/ui/components/primitives/button"
import { GameModal } from "@/game/ui/components/common/GameModal"
import { LobbyMutationError } from "@/game/ui/components/lobby/components/LobbyMutationError"
import { lobbyCopy } from "@/game/ui/strings/lobby"

export function LobbyWaitingDialog({
  onClose,
  onClearReadiness,
  mutationError,
  inFlight,
}: {
  onClose: () => void
  onClearReadiness: () => void
  mutationError: string | null
  inFlight: boolean
}) {
  return (
    <GameModal title={lobbyCopy.waitingTitle} onClose={onClose}>
      <Button
        variant="outline"
        className="min-h-12 w-full"
        disabled={inFlight}
        onClick={onClearReadiness}
      >
        {lobbyCopy.waitingAction}
      </Button>
      {mutationError && <LobbyMutationError message={mutationError} />}
    </GameModal>
  )
}
