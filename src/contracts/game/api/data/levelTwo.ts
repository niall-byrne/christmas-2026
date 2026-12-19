type LevelTwoRoundStatus =
  | "level_instructions"
  | "level_countdown"
  | "level_in_progress"
  | "level_complete"

export enum LevelTwoRole {
  PLANTER = "planter",
  DECORATOR = "decorator",
}

export enum LevelTwoOrnamentKind {
  STANDARD = "standard",
  EXPENSIVE = "expensive",
}

export enum LevelTwoTreeMode {
  IDLE = "idle",
  MOVING_LEFT = "moving_left",
  MOVING_RIGHT = "moving_right",
  PLANTING = "planting",
  PLANTED = "planted",
  TACKLED = "tackled",
}

export enum LevelTwoDogStatus {
  HIDDEN = "hidden",
  CHASING = "chasing",
  RETREATING = "retreating",
}

export enum LevelTwoPlanterActionType {
  MOVE_LEFT = "move_left",
  MOVE_RIGHT = "move_right",
  SYNC_POSITION = "sync_position",
  PLANT = "plant",
}

export enum LevelTwoDecoratorActionType {
  DROP = "drop",
  LAND = "land",
}

type LevelTwoAssetKind =
  "tree" | "dog" | "ornament_standard" | "ornament_expensive"

type LevelTwoSpriteFormat = "animated_webp" | "gif" | "png" | "svg"

type LevelTwoSpriteAnchor = "bottom_center" | "center"

interface LevelTwoTrimInsets {
  top: number
  right: number
  bottom: number
  left: number
}

interface LevelTwoSpriteDimensions {
  authoringWidthPx: number
  authoringHeightPx: number
  laneWidthPct: number
  maxLaneHeightPct: number
  maxFileSizeKb: number
}

interface LevelTwoSpriteDescriptor {
  assetKey: string
  kind: LevelTwoAssetKind
  format: LevelTwoSpriteFormat
  anchor: LevelTwoSpriteAnchor
  dimensions: LevelTwoSpriteDimensions
  trimInsets: LevelTwoTrimInsets
  src: string
}

export interface LevelTwoAssetManifest {
  assets: LevelTwoSpriteDescriptor[]
}

export const LEVEL_TWO_TUNING = {
  countdownDurationMs: 15_000,
  roundDurationMs: 120_000,
  laneMinX: 0,
  laneMaxX: 100,
  decoratorCenterX: 50,
  minPlantX: 10,
  moveSpeedPerSec: 12,
  retreatSpeedPerSec: 24,
  positionGracePxOrLanePct: 3,
  minPositionSyncIntervalMs: 250,
  plantDurationMs: 1_500,
  stationaryThresholdMs: 5_000,
  highRiskStationaryMs: 15_000,
  baseDogSpawnChance: 0.15,
  maxDogSpawnChance: 0.7,
  dogChaseSpeedPerSec: 18,
  dogRetreatSpeedPerSec: 24,
  tackleDistanceTolerance: 8,
  tacklePenaltyMs: 15_000,
  standardOrnamentPoints: 10,
  expensiveOrnamentPoints: 25,
  startingExpensiveOrnaments: 4,
  dropCooldownMs: 800,
  maxConcurrentDrops: 3,
  hitToleranceX: 6,
} as const

export interface LevelTwoTreeState {
  positionX: number
  mode: LevelTwoTreeMode
  plantReadyAt: string | null
  stationarySince: string | null
  tackledUntil: string | null
  lastMovedAt: string | null
  lastUpdatedAt: string | null
}

export interface LevelTwoDogState {
  status: LevelTwoDogStatus
  positionX: number
  spawnedAt: string | null
  lastUpdatedAt: string | null
}

export interface LevelTwoHungOrnament {
  id: string
  kind: LevelTwoOrnamentKind
  offsetX: number
  offsetY: number
  points: number
  hungAt: string
}

export interface LevelTwoActiveDrop {
  dropId: string
  kind: LevelTwoOrnamentKind
  targetX: number
  points: number
  startedAt: string
}

export interface LevelTwoTeamState {
  planterPlayerId: string | null
  decoratorPlayerId: string | null
  levelTwoPoints: number
  remainingExpensiveOrnaments: number
  lastDropAt: string | null
  tree: LevelTwoTreeState
  dog: LevelTwoDogState
  hungOrnaments: LevelTwoHungOrnament[]
  activeDrops: LevelTwoActiveDrop[]
}

export interface LevelTwoSnapshot {
  roundStatus: LevelTwoRoundStatus
  roundStartedAt: string | null
  roundEndsAt: string | null
  completedAt: string | null
  readinessByPlayerId: Record<string, boolean>
  teamsById: Record<string, LevelTwoTeamState>
}

export type LevelTwoPlanterActionRequest =
  | {
      action: LevelTwoPlanterActionType.MOVE_LEFT
      positionX?: number
      dogPositionX?: number
    }
  | {
      action: LevelTwoPlanterActionType.MOVE_RIGHT
      positionX?: number
      dogPositionX?: number
    }
  | {
      action: LevelTwoPlanterActionType.SYNC_POSITION
      positionX?: number
      dogPositionX?: number
    }
  | {
      action: LevelTwoPlanterActionType.PLANT
      positionX?: number
      dogPositionX?: number
    }

export type LevelTwoDecoratorActionRequest =
  | {
      action: LevelTwoDecoratorActionType.DROP
      kind: LevelTwoOrnamentKind
      targetX?: number
    }
  | {
      action: LevelTwoDecoratorActionType.LAND
      dropId: string
      landedAtX?: number
    }

export interface LevelTwoLifecycleResponse {
  roundStatus: LevelTwoRoundStatus
  roundStartedAt: string | null
  roundEndsAt: string | null
  readinessByPlayerId: Record<string, boolean>
  teamsById: Record<string, LevelTwoTeamState>
}

export interface LevelTwoReadyResponse extends LevelTwoLifecycleResponse {
  ready: boolean
}

export interface LevelTwoPlanterActionResponse {
  action: LevelTwoPlanterActionType
  acceptedPositionX: number
  acceptedDogPositionX: number
  tree: LevelTwoTreeState
  dog: LevelTwoDogState
  levelTwoPoints: number
  hungOrnaments: LevelTwoHungOrnament[]
  activeDrops: LevelTwoActiveDrop[]
  remainingExpensiveOrnaments: number
}

export interface LevelTwoDecoratorActionResponse {
  action: LevelTwoDecoratorActionType
  activeDrops: LevelTwoActiveDrop[]
  landed?: boolean
  award?: number
  levelTwoPoints: number
  teamScore: number
}

export interface LevelTwoDoneResponse {
  currentLevel: 2 | 3
}
