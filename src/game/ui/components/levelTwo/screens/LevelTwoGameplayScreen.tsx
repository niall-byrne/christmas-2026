"use client"

import Image from "next/image"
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

export function LevelTwoGameplayScreen({
  snapshot,
  identity,
  levelTwo,
  serverOffsetMs,
  inFlight,
  mutationError,
  onPlanterAction,
  onDecoratorAction,
}: {
  snapshot: GameReadResponse
  identity: LobbyIdentity
  levelTwo: LevelTwoSnapshot
  serverOffsetMs: number
  inFlight: boolean
  mutationError: string | null
  onPlanterAction: (body: LevelTwoPlanterActionRequest) => void
  onDecoratorAction: (body: LevelTwoDecoratorActionRequest) => void
}) {
  const {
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
    plantDisabled,
    movementLocked,
    dropDisabled,
    canDropExpensive,
    cooldownRemainingMs,
    tackledUsesDecoratedSprite,
    displayTreePositionX,
    displayDogPositionX,
    runLocalPlanterAction,
  } = useLevelTwoGameplayController({
    snapshot,
    identity,
    levelTwo,
    serverOffsetMs,
    onPlanterAction,
    onDecoratorAction,
  })

  return (
    <GameScreenShell
      title="Level 2 — Christmas Tree Decorating"
      identityLabel={`${roleLabel}${identity.playerId ? ` · ${snapshot.players.find((p) => p.playerId === identity.playerId)?.name ?? ""}` : ""}`}
      headerStatus={
        <span className="rounded-lg border-2 px-3 py-2 font-black" role="timer">
          {countdown ?? 0}s
        </span>
      }
    >
      <section className="mx-auto max-w-5xl">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border-2 px-4 py-3">
          <div>
            <p className="text-sm font-bold">Team points</p>
            <strong className="text-2xl">
              {teamState?.levelTwoPoints ?? 0}
            </strong>
          </div>
          <div>
            <p className="text-sm font-bold">Team score</p>
            <strong className="text-2xl">{team?.score ?? 0}</strong>
          </div>
          <div>
            <p className="text-sm font-bold">Expensive ornaments</p>
            <strong className="text-2xl">
              {teamState?.remainingExpensiveOrnaments ?? 0}
            </strong>
          </div>
        </div>

        <div
          className="relative h-[320px] overflow-hidden rounded-xl border-2 bg-sky-100 sm:h-[420px]"
          aria-label="Level Two gameplay lane"
        >
          <div className="absolute right-0 bottom-[72px] left-0 border-b-4 border-amber-950" />
          {teamState && (
            <>
              {tree?.mode === LevelTwoTreeMode.TACKLED ? (
                <Image
                  src={
                    tackledUsesDecoratedSprite
                      ? "/level-two/tree-decorated-tackled.gif"
                      : "/level-two/tree-bare-tackled.gif"
                  }
                  width={270}
                  height={480}
                  unoptimized
                  alt="Christmas tree being tackled by the dog"
                  className="absolute bottom-[72px] z-30 max-h-[48%] w-[20%] max-w-[270px] -translate-x-1/2 object-contain"
                  style={{ left: `${displayTreePositionX}%` }}
                />
              ) : (
                <>
                  <Image
                    src={
                      teamState.hungOrnaments.length > 0
                        ? "/level-two/tree-decorated.png"
                        : "/level-two/tree-bare.png"
                    }
                    width={145}
                    height={240}
                    alt={
                      teamState.hungOrnaments.length > 0
                        ? "Decorated Christmas tree"
                        : "Bare Christmas tree"
                    }
                    className="absolute bottom-[72px] z-20 max-h-[48%] w-[20%] max-w-[145px] -translate-x-1/2 object-contain"
                    style={{ left: `${displayTreePositionX}%` }}
                  />
                  {dog?.status === LevelTwoDogStatus.CHASING && (
                    <Image
                      src="/level-two/dog-running.gif"
                      width={181}
                      height={140}
                      unoptimized
                      alt="Running dog chasing the tree"
                      className="absolute bottom-[72px] z-30 max-h-[28%] w-[18%] max-w-[181px] -translate-x-1/2 -scale-x-100 object-contain"
                      style={{ left: `${displayDogPositionX}%` }}
                    />
                  )}
                  {dog?.status === LevelTwoDogStatus.RETREATING && (
                    <Image
                      src="/level-two/dog-running.gif"
                      width={181}
                      height={140}
                      unoptimized
                      alt="Dog retreating"
                      className="absolute bottom-[72px] z-30 max-h-[28%] w-[18%] max-w-[181px] -translate-x-1/2 -scale-x-100 object-contain"
                      style={{ left: `${displayDogPositionX}%` }}
                    />
                  )}
                </>
              )}
              {tree?.mode !== LevelTwoTreeMode.TACKLED &&
                teamState.hungOrnaments.map((ornament) => (
                  <Image
                    key={ornament.id}
                    src={
                      ornament.kind === LevelTwoOrnamentKind.EXPENSIVE
                        ? "/level-two/ornament-expensive.png"
                        : "/level-two/ornament-standard.png"
                    }
                    width={
                      ornament.kind === LevelTwoOrnamentKind.EXPENSIVE ? 30 : 49
                    }
                    height={70}
                    alt=""
                    className="absolute z-40 w-[5%] max-w-[49px] -translate-x-1/2 -translate-y-1/2"
                    style={{
                      left: `${Math.max(0, Math.min(100, ornament.offsetX))}%`,
                      bottom: `calc(72px + ${Math.max(0, Math.min(100, ornament.offsetY))}% )`,
                    }}
                  />
                ))}
              {activeDrops.map((drop) => (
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
                  className="level-two-falling-ornament absolute z-50 w-[5%] max-w-[49px] -translate-x-1/2"
                  style={{ left: `${drop.targetX}%`, top: "8%" }}
                />
              ))}
            </>
          )}
        </div>

        {mutationError && (
          <p
            role="alert"
            className="mt-4 font-semibold text-red-900 dark:text-red-100"
          >
            {mutationError}
          </p>
        )}

        {isPlanter && (
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Button
              variant="outline"
              disabled={inFlight || movementLocked}
              onClick={() =>
                runLocalPlanterAction({
                  action: LevelTwoPlanterActionType.MOVE_LEFT,
                })
              }
            >
              Move Left
            </Button>
            <Button
              variant="outline"
              disabled={inFlight || movementLocked}
              onClick={() =>
                runLocalPlanterAction({
                  action: LevelTwoPlanterActionType.MOVE_RIGHT,
                })
              }
            >
              Move Right
            </Button>
            <Button
              className="col-span-2 sm:col-span-1"
              disabled={inFlight || plantDisabled}
              onClick={() =>
                onPlanterAction({ action: LevelTwoPlanterActionType.PLANT })
              }
            >
              Plant
            </Button>
            {plantHint && (
              <p
                role="status"
                className="col-span-full rounded-lg border-2 px-4 py-3 text-center font-bold"
              >
                {plantHint}
              </p>
            )}
          </div>
        )}

        {isDecorator && (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <Button
              disabled={inFlight || dropDisabled}
              onClick={() =>
                onDecoratorAction({
                  action: LevelTwoDecoratorActionType.DROP,
                  kind: LevelTwoOrnamentKind.STANDARD,
                })
              }
            >
              Drop Standard
            </Button>
            <Button
              variant="outline"
              disabled={inFlight || dropDisabled || !canDropExpensive}
              onClick={() =>
                onDecoratorAction({
                  action: LevelTwoDecoratorActionType.DROP,
                  kind: LevelTwoOrnamentKind.EXPENSIVE,
                })
              }
            >
              Drop Expensive
            </Button>
            {activeDrops.length >= LEVEL_TWO_TUNING.maxConcurrentDrops && (
              <p
                role="status"
                className="rounded-lg border-2 px-4 py-3 text-center font-bold sm:col-span-2"
              >
                Maximum falling ornaments reached
              </p>
            )}
            {cooldownRemainingMs > 0 && (
              <p
                role="status"
                className="rounded-lg border-2 px-4 py-3 text-center font-bold sm:col-span-2"
              >
                Ornament cooldown — {Math.ceil(cooldownRemainingMs / 100) / 10}{" "}
                seconds
              </p>
            )}
          </div>
        )}

        {!isPlanter && !isDecorator && (
          <p
            role="status"
            className="mt-4 rounded-lg border-2 px-4 py-3 text-center font-bold"
          >
            Your team role was not assigned.
          </p>
        )}
      </section>
    </GameScreenShell>
  )
}
