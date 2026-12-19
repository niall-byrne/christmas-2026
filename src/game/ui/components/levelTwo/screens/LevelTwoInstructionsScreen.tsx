"use client"

import type { GameReadResponse } from "@/contracts/game/api/data/game"
import {
  LEVEL_TWO_TUNING,
  LevelTwoRole,
  type LevelTwoSnapshot,
} from "@/contracts/game/api/data/levelTwo"
import type { LobbyIdentity } from "@/game/ui/state/hooks/lobby/useLobbyController"
import { Button } from "@/ui/components/primitives/button"
import { GameScreenShell } from "@/game/ui/components/common/GameScreenShell"
import { GameCountdown } from "@/game/ui/components/common/GameCountdown"
import { useLevelTwoInstructionsController } from "@/game/ui/state/hooks/levelTwo/useLevelTwoInstructionsController"
import { LevelTwoRoleCard } from "@/game/ui/components/levelTwo/LevelTwoRoleCard"
import { useLevelTwoAssetPreload } from "@/game/ui/state/hooks/levelTwo/useLevelTwoAssetPreload"

export function LevelTwoInstructionsScreen({
  snapshot,
  identity,
  levelTwo,
  ready,
  inFlight,
  mutationError,
  serverOffsetMs,
  onReady,
  onWait,
  onSelectRole,
  onDeselectRole,
}: {
  snapshot: GameReadResponse
  identity: LobbyIdentity
  levelTwo: LevelTwoSnapshot | undefined
  ready: boolean | null
  inFlight: boolean
  mutationError: string | null
  serverOffsetMs: number
  onReady: () => void
  onWait: () => void
  onSelectRole: (role: LevelTwoRole) => void
  onDeselectRole: () => void
}) {
  const assetStatus = useLevelTwoAssetPreload()

  const {
    teamState,
    planterName,
    decoratorName,
    rolesReady,
    countdownEndsAt,
    countdown,
  } = useLevelTwoInstructionsController({
    snapshot,
    identity,
    levelTwo,
    serverOffsetMs,
  })

  return (
    <GameScreenShell title="Level 2 — Christmas Tree Decorating">
      <section className="mx-auto max-w-3xl rounded-xl border-2 p-4 sm:p-6">
        <h2 className="text-2xl font-black">Choose your team roles</h2>
        <p className="mt-2 leading-relaxed">
          Planters move the tree and avoid the dog. Decorators drop ornaments
          onto the planted tree. Both roles must be filled before the team can
          begin.
        </p>

        {assetStatus !== "ready" && (
          <p
            role="status"
            className={`mt-4 rounded-lg border-2 px-4 py-3 font-bold ${
              assetStatus === "error"
                ? "border-red-800 bg-red-100 text-red-950"
                : "border-blue-800 bg-blue-100 text-blue-950"
            }`}
          >
            {assetStatus === "error"
              ? "Some game images could not be loaded."
              : "Loading game images..."}
          </p>
        )}

        {countdownEndsAt == null ? (
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <LevelTwoRoleCard
              role={LevelTwoRole.PLANTER}
              slotPlayerId={teamState?.planterPlayerId ?? null}
              currentPlayerId={identity.playerId}
              teammateName={planterName}
              oppositeSlotPlayerId={teamState?.decoratorPlayerId ?? null}
              inFlight={inFlight}
              onSelect={onSelectRole}
              onDeselect={onDeselectRole}
              onSwitch={onSelectRole}
            />
            <LevelTwoRoleCard
              role={LevelTwoRole.DECORATOR}
              slotPlayerId={teamState?.decoratorPlayerId ?? null}
              currentPlayerId={identity.playerId}
              teammateName={decoratorName}
              oppositeSlotPlayerId={teamState?.planterPlayerId ?? null}
              inFlight={inFlight}
              onSelect={onSelectRole}
              onDeselect={onDeselectRole}
              onSwitch={onSelectRole}
            />
          </div>
        ) : (
          <div className="mt-5">
            <GameCountdown
              countdown={
                countdown ?? LEVEL_TWO_TUNING.countdownDurationMs / 1000
              }
              prefix="Game starts in"
              secondsLabel="seconds"
              announcement="Level Two is starting."
            />
          </div>
        )}

        {mutationError && (
          <p
            role="alert"
            className="mt-4 font-semibold text-red-900 dark:text-red-100"
          >
            {mutationError}
          </p>
        )}

        {countdownEndsAt == null ? (
          <Button
            className="mt-6 min-h-12 w-full text-base font-black"
            disabled={
              inFlight ||
              ready === null ||
              !rolesReady ||
              assetStatus === "loading" ||
              assetStatus === "error"
            }
            onClick={ready ? onWait : onReady}
          >
            {inFlight
              ? "Working..."
              : assetStatus === "loading"
                ? "Loading game images..."
                : assetStatus === "error"
                  ? "Game images unavailable"
                  : !rolesReady
                    ? "Fill both role slots before readying"
                    : ready
                      ? "Wait"
                      : "Ready"}
          </Button>
        ) : (
          <Button
            variant="outline"
            className="mt-6 min-h-12 w-full border-red-800 bg-red-100 text-red-950"
            disabled={inFlight}
            onClick={onWait}
          >
            Cancel Ready
          </Button>
        )}
      </section>
    </GameScreenShell>
  )
}
