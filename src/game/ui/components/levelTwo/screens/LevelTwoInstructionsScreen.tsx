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
import { gameActionStyles } from "@/game/ui/strings/actionStyles"
import { gameSoundEvents } from "@/game/ui/sound/gameSoundEventGenerator"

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
        <h2 className="text-2xl font-black">
          {countdownEndsAt == null
            ? "Choose your team roles"
            : "Roles selected — game starting"}
        </h2>
        <div className="mt-2 space-y-2 leading-relaxed">
          <p>
            Planters move the tree, press Plant, and wait for planting to
            finish. After planting, move the tree again before planting it
            again.
          </p>
          <p>
            Decorators drop ornaments toward the tree. An ornament scores only
            while the tree is planted and the ornament reaches it; successful
            ornaments add 10 times their base points.
          </p>
          <p>
            Keep a planted tree moving to avoid the dog. A tackle locks the
            tree, clears its hung ornaments, and ends after the tackle timer.
            Both roles must be filled before the team can begin.
          </p>
        </div>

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

        {countdownEndsAt == null && ready === true && (
          <p
            role="status"
            aria-live="polite"
            className="mt-5 rounded-lg border-2 border-amber-950 bg-amber-100 px-4 py-3 text-center font-black text-amber-950"
          >
            Waiting for all players...
          </p>
        )}

        {countdownEndsAt == null ? (
          <Button
            className={`mt-6 min-h-12 w-full text-base font-black ${
              ready ? gameActionStyles.cancel : gameActionStyles.ready
            }`}
            disabled={
              inFlight ||
              ready === null ||
              !rolesReady ||
              assetStatus === "loading" ||
              assetStatus === "error"
            }
            data-game-sound-suppress="true"
            onClick={() => {
              if (ready) {
                gameSoundEvents.readyDeselected()
                onWait()
              } else {
                gameSoundEvents.readySelected()
                onReady()
              }
            }}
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
                      ? "I'm not ready!"
                      : "Ready"}
          </Button>
        ) : (
          <Button
            variant="outline"
            className={`mt-6 min-h-12 w-full ${gameActionStyles.cancel}`}
            disabled={inFlight}
            data-game-sound-suppress="true"
            onClick={() => {
              gameSoundEvents.readyDeselected()
              onWait()
            }}
          >
            I&apos;m not ready!
          </Button>
        )}
      </section>
    </GameScreenShell>
  )
}
