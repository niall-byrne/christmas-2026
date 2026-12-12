"use client"

import type {
  PlayerState,
  PlayerUnassignedState,
} from "@/contracts/game/api/data/player"
import type { TeamState } from "@/contracts/game/api/data/team"
import { GamePlayerReadinessBadge } from "@/game/ui/components/common/GamePlayerReadinessBadge"
import { GameScreenShell } from "@/game/ui/components/common/GameScreenShell"
import { LobbyRemovalVoteDialog } from "@/game/ui/components/lobby/dialogs/LobbyRemovalVoteDialog"
import { Button } from "@/ui/components/primitives/button"
import { lobbyCopy } from "@/game/ui/strings/lobby"

export type LobbyPlayerDetailsScreenProps = {
  player: PlayerState | PlayerUnassignedState
  team: TeamState | null
  isLocal: boolean
  voteStatus: { pending: boolean; approved: boolean } | null
  voteStatusLoading: boolean
  voteStatusError: string | null
  mutationError: string | null
  inFlight: boolean
  confirmRemoval: boolean
  confirmRetract: boolean
  onBack: () => void
  onRetryStatus: () => void
  onOpenRemovalConfirm: () => void
  onOpenRetractConfirm: () => void
  onCloseRemovalConfirm: () => void
  onCloseRetractConfirm: () => void
  onApproveRemoval: () => void
  onRetractRemoval: () => void
}

export function LobbyPlayerDetailsScreen({
  player,
  team,
  isLocal,
  voteStatus,
  voteStatusLoading,
  voteStatusError,
  mutationError,
  inFlight,
  confirmRemoval,
  confirmRetract,
  onBack,
  onRetryStatus,
  onOpenRemovalConfirm,
  onOpenRetractConfirm,
  onCloseRemovalConfirm,
  onCloseRetractConfirm,
  onApproveRemoval,
  onRetractRemoval,
}: LobbyPlayerDetailsScreenProps) {
  return (
    <GameScreenShell title={lobbyCopy.playerDetails}>
      <section className="rounded-xl border-2 p-5">
        <Button variant="outline" className="mb-4 min-h-12" onClick={onBack}>
          ← {lobbyCopy.teamBack}
        </Button>
        <h2 className="text-2xl font-bold">
          {player.name}
          {isLocal ? ` (${lobbyCopy.localIdentity})` : ""}
        </h2>
        <p className="mt-3 font-semibold">
          {team ? lobbyCopy.playerTeam(team.name) : lobbyCopy.playerUnassigned}
        </p>
        <div className="mt-2">
          <GamePlayerReadinessBadge
            ready={player.ready}
            readyLabel={lobbyCopy.playerReady}
            waitingLabel={lobbyCopy.playerWaiting}
          />
        </div>
        {!isLocal && (
          <div className="mt-5">
            {voteStatusLoading || (!voteStatus && !voteStatusError) ? (
              <p role="status" className="font-semibold">
                {lobbyCopy.loading}
              </p>
            ) : voteStatusError ? (
              <div>
                <p
                  role="alert"
                  className="font-bold text-red-800 dark:text-red-200"
                >
                  {voteStatusError}
                </p>
                <Button
                  variant="outline"
                  className="mt-3 min-h-12 w-full"
                  onClick={onRetryStatus}
                >
                  {lobbyCopy.retry}
                </Button>
              </div>
            ) : voteStatus?.approved ? (
              <Button
                variant="outline"
                className="min-h-12 w-full"
                disabled={inFlight}
                onClick={onOpenRetractConfirm}
              >
                {lobbyCopy.removalRetract}
              </Button>
            ) : (
              <Button
                variant="destructive"
                className="min-h-12 w-full"
                disabled={inFlight}
                onClick={onOpenRemovalConfirm}
              >
                {lobbyCopy.removalVote}
              </Button>
            )}
          </div>
        )}
      </section>
      {confirmRemoval && (
        <LobbyRemovalVoteDialog
          action="approve"
          mutationError={mutationError}
          inFlight={inFlight}
          onClose={onCloseRemovalConfirm}
          onConfirm={onApproveRemoval}
        />
      )}
      {confirmRetract && (
        <LobbyRemovalVoteDialog
          action="retract"
          mutationError={mutationError}
          inFlight={inFlight}
          onClose={onCloseRetractConfirm}
          onConfirm={onRetractRemoval}
        />
      )}
    </GameScreenShell>
  )
}
