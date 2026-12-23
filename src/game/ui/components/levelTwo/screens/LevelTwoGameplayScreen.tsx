"use client"

import Image from "next/image"
import { ArrowLeft, ArrowRight } from "lucide-react"
import { useEffect } from "react"
import type { GameReadResponse } from "@/contracts/game/api/data/game"
import {
  LEVEL_TWO_TUNING,
  LevelTwoDecoratorActionType,
  LevelTwoDogStatus,
  LevelTwoOrnamentKind,
  LevelTwoPlanterActionType,
  LevelTwoTreeMode,
  type LevelTwoDecoratorActionRequest,
  type LevelTwoPlanterActionRequest,
  type LevelTwoSnapshot,
} from "@/contracts/game/api/data/levelTwo"
import type { LobbyIdentity } from "@/game/ui/state/hooks/lobby/useLobbyController"
import { Button } from "@/ui/components/primitives/button"
import { GameScreenShell } from "@/game/ui/components/common/GameScreenShell"
import { useLevelTwoGameplayController } from "@/game/ui/state/hooks/levelTwo/useLevelTwoGameplayController"
import { gameActionStyles } from "@/game/ui/strings/actionStyles"
import {
  LEVEL_TWO_URGENT_SECONDS,
  levelTwoCopy,
} from "@/game/ui/strings/levelTwo"
import { gameSoundEvents } from "@/game/ui/sound/gameSoundEventGenerator"

export function LevelTwoGameplayScreen({
  snapshot,
  identity,
  levelTwo,
  serverOffsetMs,
  mutationError,
  onPlanterAction,
  onDecoratorAction,
}: {
  snapshot: GameReadResponse
  identity: LobbyIdentity
  levelTwo: LevelTwoSnapshot
  serverOffsetMs: number
  mutationError: string | null
  onPlanterAction: (
    body: LevelTwoPlanterActionRequest
  ) => Promise<unknown> | void
  onDecoratorAction: (
    body: LevelTwoDecoratorActionRequest
  ) => Promise<unknown> | void
}) {
  const {
    nowMs,
    countdown,
    teamState,
    team,
    tree,
    dog,
    activeDrops,
    isPlanter,
    isDecorator,
    roleLabel,
    plantHint,
    plantingRemainingMs,
    plantDisabled,
    movementLocked,
    movementAnimating,
    dropDisabled,
    canDropExpensive,
    cooldownRemainingMs,
    displayTreePositionX,
    displayDogPositionX,
    ornamentFeedback,
    ornamentFeedbackRevision,
    runLocalDecoratorAction,
    runLocalPlanterAction,
  } = useLevelTwoGameplayController({
    snapshot,
    identity,
    levelTwo,
    serverOffsetMs,
    onPlanterAction,
    onDecoratorAction,
  })

  const ornamentIsVisible = (drop: (typeof activeDrops)[number]) => {
    const startedAtMs = new Date(drop.startedAt).getTime()
    if (!Number.isFinite(startedAtMs)) return true
    const elapsedMs = Math.max(0, nowMs - startedAtMs)
    const durationMs = drop.landed
      ? LEVEL_TWO_TUNING.ornamentFallDurationMs / 2
      : LEVEL_TWO_TUNING.ornamentFallDurationMs
    return elapsedMs < durationMs
  }

  const visibleActiveDrops = activeDrops.filter(ornamentIsVisible)

  const controlsMovementLocked = movementLocked || movementAnimating

  useEffect(() => {
    if (!isPlanter || controlsMovementLocked) return

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.repeat) return
      if (event.key === "ArrowLeft") {
        event.preventDefault()
        gameSoundEvents.levelTwoTreeMoved(snapshot.game.gameId)
        runLocalPlanterAction({
          action: LevelTwoPlanterActionType.MOVE_LEFT,
        })
      } else if (event.key === "ArrowRight") {
        event.preventDefault()
        gameSoundEvents.levelTwoTreeMoved(snapshot.game.gameId)
        runLocalPlanterAction({
          action: LevelTwoPlanterActionType.MOVE_RIGHT,
        })
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [
    controlsMovementLocked,
    isPlanter,
    runLocalPlanterAction,
    snapshot.game.gameId,
  ])

  function handlePlant() {
    if (plantDisabled) return
    void onPlanterAction({ action: LevelTwoPlanterActionType.PLANT })
  }

  return (
    <GameScreenShell
      title={levelTwoCopy.title}
      identityLabel={`${roleLabel}${identity.playerId ? ` · ${snapshot.players.find((p) => p.playerId === identity.playerId)?.name ?? ""}` : ""}`}
      headerStatus={
        <span
          className={
            countdown !== null &&
            countdown > 0 &&
            countdown <= LEVEL_TWO_URGENT_SECONDS
              ? "rounded-lg border-2 border-red-950 bg-red-100 px-3 py-2 font-black text-red-950"
              : "rounded-lg border-2 px-3 py-2 font-black"
          }
          role="timer"
        >
          {levelTwoCopy.secondsShort(countdown ?? 0)}
        </span>
      }
    >
      <section className="mx-auto max-w-5xl">
        <div className="mb-3 grid grid-cols-3 items-center gap-1 rounded-lg border-2 px-2 py-2 sm:mb-4 sm:gap-3 sm:px-4 sm:py-3">
          <div>
            <p className="truncate text-[0.7rem] leading-tight font-bold sm:text-sm">
              <span className="sm:hidden">Points</span>
              <span className="hidden sm:inline">
                {levelTwoCopy.teamPoints}
              </span>
            </p>
            <strong className="text-lg sm:text-2xl">
              {teamState?.levelTwoPoints ?? 0}
            </strong>
          </div>
          <div>
            <p className="truncate text-[0.7rem] leading-tight font-bold sm:text-sm">
              <span className="sm:hidden">Score</span>
              <span className="hidden sm:inline">{levelTwoCopy.teamScore}</span>
            </p>
            <strong className="text-lg sm:text-2xl">{team?.score ?? 0}</strong>
          </div>
          <div>
            <p className="truncate text-[0.7rem] leading-tight font-bold sm:text-sm">
              <span className="sm:hidden">Special</span>
              <span className="hidden sm:inline">
                {levelTwoCopy.expensiveOrnaments}
              </span>
            </p>
            <strong className="text-lg sm:text-2xl">
              {teamState?.remainingExpensiveOrnaments ?? 0}
            </strong>
          </div>
        </div>

        <div
          className="relative h-[320px] overflow-hidden rounded-xl border-2 bg-sky-100 sm:h-[420px]"
          aria-label={levelTwoCopy.gameplayLaneLabel}
        >
          {ornamentFeedback && (
            <p
              key={ornamentFeedbackRevision}
              role="status"
              aria-live="polite"
              className={`level-two-score-popup absolute top-3 left-1/2 z-[60] w-[min(90%,32rem)] -translate-x-1/2 rounded-lg border-2 px-4 py-3 text-center text-lg font-black shadow-xl ${
                ornamentFeedback.startsWith(levelTwoCopy.ornamentHungPrefix)
                  ? gameActionStyles.success
                  : gameActionStyles.error
              }`}
            >
              {ornamentFeedback}
            </p>
          )}
          <div
            className={`absolute right-0 bottom-[72px] left-0 border-b-4 border-amber-950`}
          />
          <div
            aria-label={levelTwoCopy.decorationCraneLabel}
            className="pointer-events-none absolute top-[-28px] left-1/2 z-30 h-[88px] -translate-x-1/2"
          >
            <div className="absolute top-0 left-1/2 h-[48px] w-1 -translate-x-1/2 bg-amber-950" />
            <Image
              src={
                visibleActiveDrops.length > 0
                  ? "/level-two/grabber-open.png"
                  : "/level-two/grabber-closed.png"
              }
              width={120}
              height={120}
              unoptimized
              alt=""
              aria-hidden="true"
              draggable={false}
              tabIndex={-1}
              className="absolute top-[38px] left-1/2 w-[74px] max-w-[74px] -translate-x-1/2 object-contain"
            />
          </div>
          {teamState && (
            <>
              {tree?.mode === LevelTwoTreeMode.TACKLED ? (
                <Image
                  src={
                    teamState.hungOrnaments.length > 0
                      ? "/level-two/tree-decorated-tackled.gif"
                      : "/level-two/tree-bare-tackled.gif"
                  }
                  width={270}
                  height={480}
                  unoptimized
                  alt={levelTwoCopy.tackledTreeAlt}
                  className="absolute bottom-[72px] z-30 max-h-[48%] w-[20%] max-w-[270px] -translate-x-1/2 object-contain"
                  style={{ left: `${displayTreePositionX}%` }}
                />
              ) : (
                <>
                  <Image
                    src={
                      tree?.mode === LevelTwoTreeMode.PLANTED
                        ? teamState.hungOrnaments.length > 0
                          ? "/level-two/tree-decorated-planted.png"
                          : "/level-two/tree-bare-planted.png"
                        : teamState.hungOrnaments.length > 0
                          ? "/level-two/tree-decorated.png"
                          : "/level-two/tree-bare.png"
                    }
                    width={145}
                    height={240}
                    alt={
                      teamState.hungOrnaments.length > 0
                        ? levelTwoCopy.decoratedTreeAlt
                        : levelTwoCopy.bareTreeAlt
                    }
                    className="absolute bottom-[72px] z-20 max-h-[48%] w-[20%] max-w-[145px] -translate-x-1/2 object-contain"
                    style={{ left: `${displayTreePositionX}%` }}
                  />
                  {(dog?.status === LevelTwoDogStatus.CHASING ||
                    dog?.status === LevelTwoDogStatus.RETREATING) && (
                    <Image
                      src="/level-two/dog-running.gif"
                      width={181}
                      height={140}
                      unoptimized
                      alt={
                        dog.status === LevelTwoDogStatus.CHASING
                          ? levelTwoCopy.dogChasingAlt
                          : levelTwoCopy.dogRetreatingAlt
                      }
                      aria-hidden="true"
                      draggable={false}
                      tabIndex={-1}
                      className={`linear pointer-events-none absolute bottom-[72px] z-30 max-h-[22%] w-[11%] max-w-[120px] -translate-x-1/2 object-contain ${
                        dog.status === LevelTwoDogStatus.CHASING
                          ? "scale-x-[-1]"
                          : ""
                      }`}
                      style={{ left: `${displayDogPositionX}%` }}
                    />
                  )}
                </>
              )}
              {visibleActiveDrops.map((drop) => (
                <Image
                  key={drop.dropId}
                  src={
                    drop.kind === LevelTwoOrnamentKind.EXPENSIVE
                      ? "/level-two/ornament-expensive.png"
                      : "/level-two/ornament-standard.png"
                  }
                  width={drop.kind === LevelTwoOrnamentKind.EXPENSIVE ? 30 : 49}
                  height={70}
                  alt=""
                  style={{
                    left: "50%",
                    top: "8%",
                    width:
                      drop.kind === LevelTwoOrnamentKind.EXPENSIVE ? 30 : 49,
                    marginLeft:
                      drop.kind === LevelTwoOrnamentKind.EXPENSIVE
                        ? -15
                        : -24.5,
                    animationDuration: `${
                      drop.landed
                        ? LEVEL_TWO_TUNING.ornamentFallDurationMs / 2
                        : LEVEL_TWO_TUNING.ornamentFallDurationMs
                    }ms`,
                  }}
                  className={`level-two-falling-ornament absolute z-50 object-contain ${
                    drop.landed
                      ? "level-two-ornament-fall-hit"
                      : "level-two-ornament-fall-miss"
                  }`}
                />
              ))}
            </>
          )}
        </div>

        <div
          className="mt-3 hidden min-h-14 w-full rounded-lg border-2 px-4 py-3 text-center text-lg font-black sm:block"
          role="status"
          aria-live="polite"
          aria-label={levelTwoCopy.ornamentStatusLabel}
        >
          <span aria-hidden="true">&nbsp;</span>
        </div>

        {(dog?.status === LevelTwoDogStatus.CHASING ||
          tree?.mode === LevelTwoTreeMode.TACKLED) && (
          <p
            role="status"
            className="mt-4 rounded-lg border-2 border-amber-800 bg-amber-100 px-4 py-3 text-center font-black text-amber-950"
          >
            <span className="sm:hidden">
              {tree?.mode === LevelTwoTreeMode.TACKLED
                ? (plantHint?.replace(levelTwoCopy.tackledPrefix, "") ??
                  levelTwoCopy.tacklePleaseWait)
                : levelTwoCopy.dogChasingShort}
            </span>
            <span className="hidden sm:inline">
              {tree?.mode === LevelTwoTreeMode.TACKLED
                ? levelTwoCopy.treeTackled(
                    plantHint?.replace(levelTwoCopy.tackledPrefix, "") ??
                      levelTwoCopy.tacklePleaseWait
                  )
                : levelTwoCopy.dogChasing}
            </span>
          </p>
        )}

        {mutationError && (
          <p
            role="alert"
            className="mt-4 font-semibold text-red-900 dark:text-red-100"
          >
            {mutationError}
          </p>
        )}

        {isPlanter && (
          <div className="sticky bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 mt-3 grid grid-cols-[3rem_3rem_minmax(0,1fr)] gap-2 rounded-xl border-2 bg-background p-2 shadow-lg sm:static sm:mt-4 sm:grid-cols-3 sm:gap-3 sm:border-0 sm:p-0 sm:shadow-none">
            <Button
              className="min-h-11 w-full px-1 text-sm font-black sm:min-h-12 sm:w-auto sm:px-2 sm:text-base"
              aria-label={levelTwoCopy.moveLeft}
              disabled={controlsMovementLocked}
              onClick={() => {
                gameSoundEvents.levelTwoTreeMoved(snapshot.game.gameId)
                runLocalPlanterAction({
                  action: LevelTwoPlanterActionType.MOVE_LEFT,
                })
              }}
            >
              <ArrowLeft aria-hidden="true" />
              <span className="hidden sm:inline">{levelTwoCopy.moveLeft}</span>
            </Button>
            <Button
              className="min-h-11 w-full px-1 text-sm font-black sm:min-h-12 sm:w-auto sm:px-2 sm:text-base"
              aria-label={levelTwoCopy.moveRight}
              disabled={controlsMovementLocked}
              onClick={() => {
                gameSoundEvents.levelTwoTreeMoved(snapshot.game.gameId)
                runLocalPlanterAction({
                  action: LevelTwoPlanterActionType.MOVE_RIGHT,
                })
              }}
            >
              <ArrowRight aria-hidden="true" />
              <span className="hidden sm:inline">{levelTwoCopy.moveRight}</span>
            </Button>
            <Button
              className="min-h-11 min-w-0 px-1 text-xs font-black sm:min-h-12 sm:px-2 sm:text-base"
              disabled={plantDisabled}
              onClick={handlePlant}
            >
              {plantingRemainingMs > 0
                ? levelTwoCopy.planting((plantingRemainingMs / 1000).toFixed(1))
                : levelTwoCopy.plant}
            </Button>
            {plantHint && tree?.mode !== LevelTwoTreeMode.TACKLED && (
              <p
                role="status"
                className="col-span-full hidden rounded-lg border-2 px-2 py-2 text-center font-bold sm:block sm:px-4 sm:py-3"
              >
                <span className="sm:hidden">
                  {tree?.mode === LevelTwoTreeMode.MOVING_LEFT ||
                  tree?.mode === LevelTwoTreeMode.MOVING_RIGHT
                    ? levelTwoCopy.treeMovingShort
                    : tree?.mode === LevelTwoTreeMode.PLANTING
                      ? `${(plantingRemainingMs / 1000).toFixed(1)}s`
                      : tree?.mode === LevelTwoTreeMode.PLANTED
                        ? levelTwoCopy.treePlantedShort
                        : plantHint}
                </span>
                <span className="hidden sm:inline">{plantHint}</span>
              </p>
            )}
          </div>
        )}

        {isDecorator && (
          <div className="sticky bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 mt-3 grid grid-cols-2 gap-2 rounded-xl border-2 bg-background p-2 shadow-lg sm:static sm:mt-4 sm:gap-3 sm:border-0 sm:p-0 sm:shadow-none">
            <Button
              className="min-h-11 min-w-0 px-1 text-sm font-black sm:min-h-12 sm:px-2 sm:text-base"
              disabled={dropDisabled}
              onClick={() =>
                runLocalDecoratorAction({
                  action: LevelTwoDecoratorActionType.DROP,
                  kind: LevelTwoOrnamentKind.STANDARD,
                  targetX: LEVEL_TWO_TUNING.decoratorCenterX,
                })
              }
            >
              {levelTwoCopy.dropStandard}
            </Button>
            <Button
              className="min-h-11 min-w-0 px-1 text-sm font-black sm:min-h-12 sm:px-2 sm:text-base"
              disabled={dropDisabled || !canDropExpensive}
              onClick={() =>
                runLocalDecoratorAction({
                  action: LevelTwoDecoratorActionType.DROP,
                  kind: LevelTwoOrnamentKind.EXPENSIVE,
                  targetX: LEVEL_TWO_TUNING.decoratorCenterX,
                })
              }
            >
              {levelTwoCopy.dropExpensive}
            </Button>
            {activeDrops.length >= LEVEL_TWO_TUNING.maxConcurrentDrops && (
              <p
                role="status"
                className="rounded-lg border-2 px-4 py-3 text-center font-bold sm:col-span-2"
              >
                {levelTwoCopy.maxFallingOrnaments}
              </p>
            )}
            {cooldownRemainingMs > 0 && (
              <p
                role="status"
                className="rounded-lg border-2 px-4 py-3 text-center font-bold sm:col-span-2"
              >
                {levelTwoCopy.ornamentCooldown(
                  Math.ceil(cooldownRemainingMs / 100) / 10
                )}
              </p>
            )}
          </div>
        )}

        {!isPlanter && !isDecorator && (
          <p
            role="status"
            className="mt-4 rounded-lg border-2 px-4 py-3 text-center font-bold"
          >
            {levelTwoCopy.roleNotAssigned}
          </p>
        )}
      </section>
    </GameScreenShell>
  )
}
