"use client"

import { useEffect, useRef, useState } from "react"
import type { GameReadResponse } from "@/contracts/game/api/data/game"
import type { LobbyIdentity } from "@/game/ui/state/hooks/lobby/useLobbyController"
import {
  LEVEL_TWO_TUNING,
  LevelTwoDecoratorActionType,
  LevelTwoDogStatus,
  LevelTwoTreeMode,
  type LevelTwoSnapshot,
  type LevelTwoActiveDrop,
  type LevelTwoDecoratorActionRequest,
  type LevelTwoPlanterActionRequest,
} from "@/contracts/game/api/data/levelTwo"
import { useCountdownTimer } from "@/game/ui/state/hooks/useCountdownTimer"

export function getVisualDogChasePosition(
  currentPositionX: number,
  treePositionX: number,
  step: number
) {
  if (currentPositionX <= treePositionX) return currentPositionX
  const nextPositionX = currentPositionX - step
  return nextPositionX <= treePositionX ? treePositionX : nextPositionX
}

export function isLevelTwoDropHit(
  treeMode: string | undefined,
  targetX: number,
  treePositionX: number
) {
  return (
    treeMode === LevelTwoTreeMode.PLANTED &&
    Math.abs(targetX - treePositionX) <= LEVEL_TWO_TUNING.hitToleranceX
  )
}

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
  onPlanterAction: (
    body: LevelTwoPlanterActionRequest
  ) => Promise<unknown> | void
  onDecoratorAction: (
    body: LevelTwoDecoratorActionRequest
  ) => Promise<unknown> | void
}) {
  const [nowMs, setNowMs] = useState(() => Date.now() + serverOffsetMs)
  const [ornamentFeedback, setOrnamentFeedback] = useState<string | null>(null)
  const [ornamentFeedbackRevision, setOrnamentFeedbackRevision] = useState(0)
  const ornamentFeedbackTimerRef = useRef<number | null>(null)
  const teamState = identity.teamId ? levelTwo.teamsById[identity.teamId] : null
  const [displayTreePositionX, setDisplayTreePositionX] = useState(
    teamState?.tree.positionX ?? 0
  )
  const displayTreePositionXRef = useRef(teamState?.tree.positionX ?? 0)
  const [displayDogPositionX, setDisplayDogPositionX] = useState(
    teamState?.dog.positionX ?? LEVEL_TWO_TUNING.laneMaxX
  )
  const showOrnamentFeedback = (message: string) => {
    if (ornamentFeedbackTimerRef.current !== null) {
      window.clearTimeout(ornamentFeedbackTimerRef.current)
    }
    setOrnamentFeedback(message)
    setOrnamentFeedbackRevision((revision) => revision + 1)
    ornamentFeedbackTimerRef.current = window.setTimeout(() => {
      setOrnamentFeedback(null)
      ornamentFeedbackTimerRef.current = null
    }, 2500)
  }

  const [dropResponseActiveDrops, setDropResponseActiveDrops] = useState<
    LevelTwoActiveDrop[]
  >([])

  const activeDrops = (() => {
    const merged = new Map(
      (teamState?.activeDrops ?? []).map((drop) => [drop.dropId, drop])
    )
    for (const drop of dropResponseActiveDrops) {
      merged.set(drop.dropId, drop)
    }
    return Array.from(merged.values())
  })()

  useEffect(() => {
    return () => {
      if (ornamentFeedbackTimerRef.current !== null) {
        window.clearTimeout(ornamentFeedbackTimerRef.current)
      }
    }
  }, [])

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
    const targetTree = teamState?.tree.positionX ?? 0
    let previousTimestamp = performance.now()

    const timer = window.setInterval(() => {
      const timestamp = performance.now()
      const dt = Math.min(0.05, (timestamp - previousTimestamp) / 1000)
      previousTimestamp = timestamp
      setDisplayTreePositionX((current) => {
        const delta = targetTree - current
        if (Math.abs(delta) < 0.1) {
          displayTreePositionXRef.current = targetTree
          return targetTree
        }
        const step = LEVEL_TWO_TUNING.treeVisualSpeedPerSec * dt
        const next = current + Math.max(-step, Math.min(step, delta))
        displayTreePositionXRef.current = next
        return next
      })
    }, 16)

    return () => window.clearInterval(timer)
  }, [teamState?.tree.positionX])

  useEffect(() => {
    const targetDog =
      teamState?.dog.status === LevelTwoDogStatus.CHASING
        ? LEVEL_TWO_TUNING.dogChaseTargetX
        : LEVEL_TWO_TUNING.laneMaxX
    const dogSpeed =
      teamState?.dog.status === LevelTwoDogStatus.CHASING
        ? LEVEL_TWO_TUNING.dogChaseSpeedPerSec
        : teamState?.dog.status === LevelTwoDogStatus.RETREATING
          ? LEVEL_TWO_TUNING.dogRetreatSpeedPerSec
          : 0
    let previousTimestamp = performance.now()

    const timer = window.setInterval(() => {
      const timestamp = performance.now()
      const dt = Math.min(0.05, (timestamp - previousTimestamp) / 1000)
      previousTimestamp = timestamp
      setDisplayDogPositionX((current) => {
        const delta = targetDog - current
        if (Math.abs(delta) < 0.1 || dogSpeed === 0) return targetDog
        const step = dogSpeed * dt
        let next = current + Math.max(-step, Math.min(step, delta))

        if (teamState?.dog.status === LevelTwoDogStatus.CHASING) {
          next = getVisualDogChasePosition(
            current,
            displayTreePositionXRef.current,
            Math.max(0, current - next)
          )
        }

        return next
      })
    }, 16)

    return () => window.clearInterval(timer)
  }, [teamState?.dog.status, teamState?.dog.positionX])

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now() + serverOffsetMs)
    }, 100)
    return () => window.clearInterval(timer)
  }, [serverOffsetMs])

  const countdown = useCountdownTimer(
    levelTwo.roundEndsAt != null,
    LEVEL_TWO_TUNING.roundDurationMs / 1000,
    levelTwo.roundEndsAt,
    serverOffsetMs
  )

  const runLocalDecoratorAction = (body: LevelTwoDecoratorActionRequest) => {
    if (dropDisabled) return
    void Promise.resolve(onDecoratorAction(body)).then((response) => {
      if (
        body.action === LevelTwoDecoratorActionType.DROP &&
        typeof response === "object" &&
        response !== null
      ) {
        const result = response as {
          landed?: boolean
          award?: number
          activeDrops?: LevelTwoActiveDrop[]
        }
        if (Array.isArray(result.activeDrops)) {
          setDropResponseActiveDrops(result.activeDrops)
        }
        if ("landed" in result) {
          if (result.landed) {
            showOrnamentFeedback(`Ornament hit — +${result.award ?? 0} points!`)
          } else if (tree?.mode !== LevelTwoTreeMode.PLANTED) {
            showOrnamentFeedback("Plant the tree first — 0 points")
          } else {
            showOrnamentFeedback("Missed the tree — 0 points")
          }
        }
      }
    })
  }

  const runLocalPlanterAction = (body: LevelTwoPlanterActionRequest) => {
    onPlanterAction(body)
  }

  const movementLocked =
    tree?.mode === LevelTwoTreeMode.PLANTING ||
    tree?.mode === LevelTwoTreeMode.TACKLED
  const movementAnimating =
    Math.abs(displayTreePositionX - (tree?.positionX ?? 0)) > 0.1
  const plantDisabled =
    !isPlanter ||
    movementLocked ||
    movementAnimating ||
    tree?.mode === LevelTwoTreeMode.PLANTED ||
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

  const plantingRemainingMs =
    tree?.mode === LevelTwoTreeMode.PLANTING && tree.plantReadyAt
      ? Math.max(0, new Date(tree.plantReadyAt).getTime() - nowMs)
      : 0

  let plantHint = ""
  if (tree?.mode === LevelTwoTreeMode.IDLE)
    plantHint = "Move the tree away from the left edge, then press Plant."
  else if (
    tree?.mode === LevelTwoTreeMode.MOVING_LEFT ||
    tree?.mode === LevelTwoTreeMode.MOVING_RIGHT
  )
    plantHint = "Tree moving — plant after it stops."
  else if (tree?.mode === LevelTwoTreeMode.PLANTED)
    plantHint =
      "Tree planted — drop ornaments near its position. The dog may appear while it stays planted."
  else if (tree?.mode === LevelTwoTreeMode.PLANTING)
    plantHint = "Planting... The tree will be ready in 1.5 seconds."
  else if (tree?.mode === LevelTwoTreeMode.TACKLED) {
    const remainingMs = tree.tackledUntil
      ? Math.max(0, new Date(tree.tackledUntil).getTime() - nowMs)
      : 0
    plantHint = `Tackled — ${Math.ceil(remainingMs / 1000)} seconds`
  } else if ((tree?.positionX ?? 0) <= LEVEL_TWO_TUNING.minPlantX) {
    plantHint = "Move the tree away from the left edge, then press Plant."
  }

  return {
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
  }
}
