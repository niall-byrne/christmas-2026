import type { GameReadResponse } from "@/contracts/game/api/data/game"
import {
  LEVEL_TWO_TUNING,
  LevelTwoDogStatus,
  LevelTwoTreeMode,
} from "@/contracts/game/api/data/levelTwo"
import { gameClientLogger } from "@/game/ui/client/logger"

export function getDogChaseCollisionDeadlineMs(
  dogPositionX: number,
  treePositionX: number,
  lastUpdatedMs: number
) {
  if (dogPositionX <= treePositionX) {
    return null
  }

  if (
    dogPositionX - treePositionX <=
    LEVEL_TWO_TUNING.tackleDistanceTolerance
  ) {
    return lastUpdatedMs
  }

  const collisionPositionX =
    treePositionX + LEVEL_TWO_TUNING.tackleDistanceTolerance
  const distanceMs =
    ((dogPositionX - collisionPositionX) /
      LEVEL_TWO_TUNING.dogChaseSpeedPerSec) *
    1000
  if (distanceMs < 0) return lastUpdatedMs

  return lastUpdatedMs + distanceMs
}

const INITIAL_RETRY_MS = 1_000
const MAX_RETRY_MS = 10_000
const MAX_TIMER_MS = 2_147_483_647

type DeadlinePollingOptions = {
  gameId: string
  fetchSnapshot: () => Promise<void>
}

export class DeadlinePolling {
  private deadline: string | undefined
  private timer: ReturnType<typeof setTimeout> | undefined
  private generation = 0
  private retryMs = INITIAL_RETRY_MS

  constructor(private readonly options: DeadlinePollingOptions) {}

  update(snapshot: GameReadResponse | null) {
    const levelOne = snapshot?.levels[1]
    const levelTwo = snapshot?.levels[2]
    const level =
      snapshot?.game.currentLevel === 1
        ? levelOne
        : snapshot?.game.currentLevel === 2
          ? levelTwo
          : undefined
    let deadline =
      level?.roundStatus === "level_in_progress" ||
      level?.roundStatus === "level_countdown"
        ? (level.roundEndsAt ?? undefined)
        : undefined

    if (snapshot?.game.currentLevel === 2 && levelTwo) {
      const levelTwoDeadlineValues = Object.values(levelTwo.teamsById).flatMap(
        (team) => {
          const deadlines: (string | null)[] = [
            team.tree.plantReadyAt,
            team.tree.tackledUntil,
          ]
          if (team.dog.status === LevelTwoDogStatus.CHASING) {
            const chaseDistance = Math.max(
              0,
              team.dog.positionX - LEVEL_TWO_TUNING.dogChaseTargetX
            )
            const chaseDeadlineMs =
              (chaseDistance / LEVEL_TWO_TUNING.dogChaseSpeedPerSec) * 1000
            if (team.dog.lastUpdatedAt) {
              const lastUpdatedMs = Date.parse(team.dog.lastUpdatedAt)
              if (Number.isFinite(lastUpdatedMs)) {
                const collisionDeadlineMs = getDogChaseCollisionDeadlineMs(
                  team.dog.positionX,
                  team.tree.positionX,
                  lastUpdatedMs
                )
                if (collisionDeadlineMs !== null) {
                  deadlines.push(new Date(collisionDeadlineMs).toISOString())
                } else {
                  deadlines.push(
                    new Date(lastUpdatedMs + chaseDeadlineMs).toISOString()
                  )
                }
              }
            }
          } else if (team.dog.status === LevelTwoDogStatus.RETREATING) {
            const retreatDistance = Math.max(
              0,
              LEVEL_TWO_TUNING.laneMaxX - team.dog.positionX
            )
            const retreatDeadlineMs =
              (retreatDistance / LEVEL_TWO_TUNING.dogRetreatSpeedPerSec) * 1000
            if (team.dog.lastUpdatedAt) {
              const lastUpdatedMs = Date.parse(team.dog.lastUpdatedAt)
              if (Number.isFinite(lastUpdatedMs)) {
                deadlines.push(
                  new Date(lastUpdatedMs + retreatDeadlineMs).toISOString()
                )
              }
            }
          } else if (
            team.dog.status === LevelTwoDogStatus.HIDDEN &&
            team.tree.mode === LevelTwoTreeMode.PLANTED &&
            team.tree.stationarySince
          ) {
            const stationarySinceMs = Date.parse(team.tree.stationarySince)
            if (Number.isFinite(stationarySinceMs)) {
              deadlines.push(
                new Date(
                  stationarySinceMs + LEVEL_TWO_TUNING.stationaryThresholdMs
                ).toISOString()
              )
            }
          }
          return deadlines
        }
      )
      const earliestLevelTwoDeadline = levelTwoDeadlineValues
        .filter((value): value is string => value !== null)
        .sort((a, b) => Date.parse(a) - Date.parse(b))[0]
      if (
        earliestLevelTwoDeadline &&
        (!deadline ||
          Date.parse(earliestLevelTwoDeadline) < Date.parse(deadline))
      ) {
        deadline = earliestLevelTwoDeadline
      }
    }

    if (deadline === this.deadline) return
    this.stop()
    if (!deadline) return

    this.deadline = deadline
    this.schedule(
      Math.max(0, Date.parse(deadline) - Date.now()),
      this.generation
    )
  }

  stop() {
    this.generation += 1
    this.deadline = undefined
    this.retryMs = INITIAL_RETRY_MS
    if (this.timer !== undefined) clearTimeout(this.timer)
    this.timer = undefined
  }

  private schedule(delayMs: number, generation: number) {
    this.timer = setTimeout(
      () => {
        this.timer = undefined
        void this.poll(generation)
      },
      Math.min(delayMs, MAX_TIMER_MS)
    )
  }

  private async poll(generation: number) {
    if (generation !== this.generation || !this.deadline) return
    const remaining = Date.parse(this.deadline) - Date.now()
    if (remaining > 0) {
      this.schedule(remaining, generation)
      return
    }

    try {
      await this.options.fetchSnapshot()
    } catch (error) {
      gameClientLogger.warn("Deadline snapshot request failed", {
        component: "DeadlinePolling",
        gameId: this.options.gameId,
        error: error instanceof Error ? error.message : String(error),
      })
    }

    if (generation !== this.generation || !this.deadline) return
    this.schedule(this.retryMs, generation)
    this.retryMs = Math.min(this.retryMs * 2, MAX_RETRY_MS)
  }
}
