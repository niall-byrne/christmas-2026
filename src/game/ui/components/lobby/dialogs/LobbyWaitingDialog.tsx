"use client"

import { Button } from "@/ui/components/primitives/button"
import { GameModal } from "@/game/ui/components/common/GameModal"
import { LobbyMutationError } from "@/game/ui/components/lobby/components/LobbyMutationError"
import { GameCountdown } from "@/game/ui/components/common/GameCountdown"
import { lobbyCopy } from "@/game/ui/strings/lobby"

export function LobbyWaitingDialog({
  onClose,
  onClearReadiness,
  mutationError,
  inFlight,
  countdown,
  countdownAnnouncement,
}: {
  onClose: () => void
  onClearReadiness: () => void
  mutationError: string | null
  inFlight: boolean
  countdown: number | null
  countdownAnnouncement: string
}) {
  return (
    <GameModal
      title={lobbyCopy.waitingTitle}
      onClose={onClose}
      closeOnBackdropClick={false}
    >
      {countdown !== null && countdown > 0 && (
        <GameCountdown
          countdown={countdown}
          prefix={lobbyCopy.countdownPrefix}
          secondsLabel={lobbyCopy.countdownSecondsLabel}
          announcement={countdownAnnouncement}
        />
      )}
      <Button
        variant="outline"
        className="min-h-12 w-full border-red-800 bg-red-100 text-red-950 hover:bg-red-200 dark:border-red-200 dark:bg-red-950 dark:text-red-100 dark:hover:bg-red-900"
        disabled={inFlight}
        onClick={onClearReadiness}
      >
        {lobbyCopy.waitingAction}
      </Button>
      {mutationError && <LobbyMutationError message={mutationError} />}
    </GameModal>
  )
}
