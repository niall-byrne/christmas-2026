"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import type { GameReadResponse } from "@/contracts/game/api/data/game"
import type { LobbyIdentity } from "@/game/ui/state/hooks/lobby/useLobbyController"
import {
  LEVEL_TWO_TUNING,
  LevelTwoDecoratorActionType,
  LevelTwoPlanterActionType,
  LevelTwoTreeMode,
  type LevelTwoSnapshot,
  type LevelTwoDecoratorActionRequest,
  type LevelTwoPlanterActionRequest,
} from "@/contracts/game/api/data/levelTwo"
import { useCountdownTimer } from "@/game/ui/state/hooks/useCountdownTimer"

export function useLevelTwoGameplayController({
  snapshot,
  identity,
  levelTwo,
  serverOffsetMs,
  onPlanterAction,
  onDecoratorAction,
}: {
  snapshot: GameReadResponse
  identity: LobbyIdentity
  levelTwo: LevelTwoSnapshot
  serverOffsetMs: number
  onPlanterAction: (body: LevelTwoPlanterActionRequest) => void
  onDecoratorAction: (body: LevelTwoDecoratorActionRequest) => void
}) {
  const [nowMs, setNowMs] = useState(0)
  const teamState = identity.teamId ? levelTwo.teamsById[identity.teamId] : null
  const [displayTreePositionX, setDisplayTreePositionX] = useState(
    teamState?.tree.positionX ?? 0
  )
  const [displayDogPositionX, setDisplayDogPositionX] = useState(
    teamState?.dog.positionX ?? LEVEL_TWO_TUNING.laneMaxX
  )
  const [tackledUsesDecoratedSprite, setTackledUsesDecoratedSprite] =
    useState(false)
  const activeDrops = useMemo(
    () => teamState?.activeDrops ?? [],
    [teamState?.activeDrops]
  )
  const landingTimers = useRef(new Map<string, number>())
  const firedLandingDropIds = useRef(new Set<string>())

  const isPlanter = teamState?.planterPlayerId === identity.playerId
  const isDecorator = teamState?.decoratorPlayerId === identity.playerId
  const roleLabel = isPlanter
    ? "Planter"
    : isDecorator
      ? "Decorator"
      : "Spectator"

  const team = identity.teamId
    ? snapshot.teams.find((entry) => entry.teamId === identity.teamId)
    : null
  const tree = teamState?.tree
  const dog = teamState?.dog

  useEffect(() => {
    let active = true
    const timer = window.setTimeout(() => {
      if (!active) return

      const storageKey = `levelTwoDecoratedTackle:${snapshot.game.gameId}:${identity.teamId ?? "none"}`
      if (tree?.mode === LevelTwoTreeMode.TACKLED) {
        setTackledUsesDecoratedSprite(
          window.sessionStorage.getItem(storageKey) === "decorated"
        )
        return
      }

      const decorated = (teamState?.hungOrnaments.length ?? 0) > 0
      setTackledUsesDecoratedSprite(decorated)
      window.sessionStorage.setItem(
        storageKey,
        decorated ? "decorated" : "bare"
      )
    }, 0)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [
    identity.teamId,
    snapshot.game.gameId,
    teamState?.hungOrnaments.length,
    tree?.mode,
  ])

  useEffect(() => {
    const targetTree = teamState?.tree.positionX ?? 0
    const targetDog = teamState?.dog.positionX ?? LEVEL_TWO_TUNING.laneMaxX
    const dogSpeed =
      teamState?.dog.status === "chasing"
        ? LEVEL_TWO_TUNING.dogChaseSpeedPerSec
        : teamState?.dog.status === "retreating"
          ? LEVEL_TWO_TUNING.dogRetreatSpeedPerSec
          : 0
    let previousTimestamp = performance.now()

    const timer = window.setInterval(() => {
      const timestamp = performance.now()
      const dt = Math.min(0.05, (timestamp - previousTimestamp) / 1000)
      previousTimestamp = timestamp
      setDisplayTreePositionX((current) => {
        const delta = targetTree - current
        if (Math.abs(delta) < 0.1) return targetTree
        const step = LEVEL_TWO_TUNING.moveSpeedPerSec * dt
        return current + Math.max(-step, Math.min(step, delta))
      })
      setDisplayDogPositionX((current) => {
        const delta = targetDog - current
        if (Math.abs(delta) < 0.1 || dogSpeed === 0) return targetDog
        const step = dogSpeed * dt
        return current + Math.max(-step, Math.min(step, delta))
      })
    }, 16)

    return () => window.clearInterval(timer)
  }, [
    teamState?.dog.positionX,
    teamState?.dog.status,
    teamState?.tree.positionX,
  ])

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      setNowMs(Date.now() + serverOffsetMs)
    })
    const timer = window.setInterval(() => {
      setNowMs(Date.now() + serverOffsetMs)
    }, 250)
    return () => {
      window.cancelAnimationFrame(frame)
      window.clearInterval(timer)
    }
  }, [serverOffsetMs])

  const countdown = useCountdownTimer(
    levelTwo.roundEndsAt != null,
    LEVEL_TWO_TUNING.roundDurationMs / 1000,
    levelTwo.roundEndsAt,
    serverOffsetMs
  )

  useEffect(() => {
    if (!isDecorator) {
      for (const timer of landingTimers.current.values()) {
        window.clearTimeout(timer)
      }
      landingTimers.current.clear()
      firedLandingDropIds.current.clear()
      return
    }

    const timers = landingTimers.current
    const firedIds = firedLandingDropIds.current
    const activeIds = new Set(activeDrops.map((drop) => drop.dropId))
    const serverNowMs = Date.now() + serverOffsetMs

    for (const drop of activeDrops) {
      if (timers.has(drop.dropId) || firedIds.has(drop.dropId)) continue
      const startedAtMs = new Date(drop.startedAt).getTime()
      const remainingMs = Number.isFinite(startedAtMs)
        ? Math.max(0, startedAtMs + 1500 - serverNowMs)
        : 1500
      const timer = window.setTimeout(() => {
        timers.delete(drop.dropId)
        firedIds.add(drop.dropId)
        onDecoratorAction({
          action: LevelTwoDecoratorActionType.LAND,
          dropId: drop.dropId,
          landedAtX: drop.targetX,
        })
      }, remainingMs)
      timers.set(drop.dropId, timer)
    }

    for (const [dropId, timer] of timers) {
      if (!activeIds.has(dropId)) {
        window.clearTimeout(timer)
        timers.delete(dropId)
      }
    }
    for (const dropId of firedIds) {
      if (!activeIds.has(dropId)) firedIds.delete(dropId)
    }
  }, [activeDrops, isDecorator, onDecoratorAction, serverOffsetMs])

  useEffect(() => {
    const timers = landingTimers.current
    const firedIds = firedLandingDropIds.current
    return () => {
      for (const timer of timers.values()) window.clearTimeout(timer)
      timers.clear()
      firedIds.clear()
    }
  }, [])

  const runLocalPlanterAction = (body: LevelTwoPlanterActionRequest) => {
    if (body.action === LevelTwoPlanterActionType.MOVE_LEFT) {
      setDisplayTreePositionX((current) =>
        Math.max(LEVEL_TWO_TUNING.laneMinX, current - 3)
      )
    } else if (body.action === LevelTwoPlanterActionType.MOVE_RIGHT) {
      setDisplayTreePositionX((current) =>
        Math.min(LEVEL_TWO_TUNING.laneMaxX, current + 3)
      )
    }
    onPlanterAction(body)
  }

  useEffect(() => {
    if (
      !isPlanter ||
      levelTwo.roundStatus !== "level_in_progress" ||
      tree?.mode === LevelTwoTreeMode.PLANTING ||
      tree?.mode === LevelTwoTreeMode.TACKLED
    ) {
      return
    }
    const timer = window.setInterval(() => {
      onPlanterAction({ action: LevelTwoPlanterActionType.SYNC_POSITION })
    }, LEVEL_TWO_TUNING.minPositionSyncIntervalMs)
    return () => window.clearInterval(timer)
  }, [isPlanter, levelTwo.roundStatus, onPlanterAction, tree?.mode])

  const movementLocked =
    tree?.mode === LevelTwoTreeMode.PLANTING ||
    tree?.mode === LevelTwoTreeMode.TACKLED
  const plantDisabled =
    !isPlanter ||
    movementLocked ||
    (tree?.positionX ?? 0) <= LEVEL_TWO_TUNING.minPlantX
  const cooldownRemainingMs = teamState?.lastDropAt
    ? Math.max(
        0,
        new Date(teamState.lastDropAt).getTime() +
          LEVEL_TWO_TUNING.dropCooldownMs -
          nowMs
      )
    : 0
  const dropDisabled =
    !isDecorator ||
    activeDrops.length >= LEVEL_TWO_TUNING.maxConcurrentDrops ||
    cooldownRemainingMs > 0
  const canDropExpensive = (teamState?.remainingExpensiveOrnaments ?? 0) > 0

  let plantHint = ""
  if (tree?.mode === LevelTwoTreeMode.PLANTING) plantHint = "Planting..."
  else if (tree?.mode === LevelTwoTreeMode.TACKLED) {
    const remainingMs = tree.tackledUntil
      ? Math.max(0, new Date(tree.tackledUntil).getTime() - nowMs)
      : 0
    plantHint = `Tackled — ${Math.ceil(remainingMs / 1000)} seconds`
  } else if ((tree?.positionX ?? 0) <= LEVEL_TWO_TUNING.minPlantX) {
    plantHint = "Move past the start line to plant"
  }

  return {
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
  }
}
