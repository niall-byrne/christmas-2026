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
import { ScrollArea } from "@/ui/components/primitives/scrollArea"
import { GameCountdown } from "@/game/ui/components/common/GameCountdown"
import { useLevelTwoInstructionsController } from "@/game/ui/state/hooks/levelTwo/useLevelTwoInstructionsController"
import { LevelTwoRoleCard } from "@/game/ui/components/levelTwo/LevelTwoRoleCard"
import { useLevelTwoAssetPreload } from "@/game/ui/state/hooks/levelTwo/useLevelTwoAssetPreload"
import { gameActionStyles } from "@/game/ui/strings/actionStyles"
import { levelTwoCopy } from "@/game/ui/strings/levelTwo"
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
    <GameScreenShell title={levelTwoCopy.title} identityLabel={identity.name}>
      <section className="mx-auto max-w-3xl rounded-xl border-2 p-4 sm:p-6">
        <h2 className="text-2xl font-black">{levelTwoCopy.chooseRolesTitle}</h2>
        <ScrollArea
          label={levelTwoCopy.instructionsLabel}
          maxHeight="28dvh"
          className="mt-2 pr-2"
        >
          <div className="space-y-3 leading-relaxed">
            <p className="font-bold">{levelTwoCopy.instructionsIntro}</p>
            <p>{levelTwoCopy.instructionsPlanter}</p>
            <p>{levelTwoCopy.instructionsDecorator}</p>
            <p>{levelTwoCopy.instructionsGoal}</p>
          </div>
        </ScrollArea>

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
              ? levelTwoCopy.assetsUnavailable
              : levelTwoCopy.assetsLoading}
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
              prefix={levelTwoCopy.countdownPrefix}
              secondsLabel={levelTwoCopy.countdownSeconds}
              announcement={levelTwoCopy.countdownAnnouncement}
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
            {levelTwoCopy.waitingForPlayers}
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
              ? levelTwoCopy.working
              : assetStatus === "loading"
                ? levelTwoCopy.assetsLoading
                : assetStatus === "error"
                  ? levelTwoCopy.imagesUnavailableAction
                  : !rolesReady
                    ? levelTwoCopy.fillRoles
                    : ready
                      ? levelTwoCopy.notReady
                      : levelTwoCopy.ready}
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
            {levelTwoCopy.notReady}
          </Button>
        )}
      </section>
    </GameScreenShell>
  )
}
