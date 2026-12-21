import type { CardState } from "@/contracts/game/api/data/card"
import type { TeamState } from "@/contracts/game/api/data/team"
import type { GamePlayerState } from "@/contracts/game/api/data/player"
import type { LevelOneSnapshot } from "@/contracts/game/api/data/levelOne"
import type { LevelTwoSnapshot } from "@/contracts/game/api/data/levelTwo"

type LessThan<
  N extends number,
  Acc extends unknown[] = [],
> = Acc["length"] extends N ? Acc[number] : LessThan<N, [...Acc, Acc["length"]]>

export const GAME_LOBBY_LEVEL = 0 as const
export const GAME_COMPLETE_LEVEL = 3 as const
export const GAME_COMPLETE_TTL_SECONDS = 86_400 as const

export const LOBBY_TUNING = {
  countdownDurationMs: 15_000,
} as const

export type ActiveGameLevel = LessThan<typeof GAME_COMPLETE_LEVEL>
type CompletedGameLevel = typeof GAME_COMPLETE_LEVEL
export type GameLevel = ActiveGameLevel | CompletedGameLevel

// POST /api/v1/games
export interface GameCreateRequest {
  name: string
  password: string
  bonusCard: string
  cards: CardState[]
}

export interface GameCreateResponse {
  gameId: string
  name: string
  level: GameLevel
}

// POST /api/v1/games/[gameId]/rematch
export interface GameRematchRequest {
  password: string
}

interface GameRematchResponse {
  gameId: string
  name: string
  level: typeof GAME_LOBBY_LEVEL
}

// POST /api/v1/games/[gameId]/join
export interface GameJoinRequest {
  password: string
}

export interface GameJoinResponse {
  gameId: string
}

interface GameSnapshotMetadata {
  gameId: string
  name: string
  revision: number
  createdAt: string
  currentLevel: GameLevel
  recipients: string[]
}

export interface TeamStanding {
  teamId: string
  name: string
  color: string
  score: number
  rank: number
  isWinner: boolean
}

interface GameRematchState {
  gameId: string
  password: string
}

interface GameCompletionState {
  bonusCard: string
  cards: CardState[]
  teamStandings: TeamStanding[]
  bonusCardWinner: {
    teamIds: string[]
  }
  rematch?: GameRematchState
}

interface GameLobbyState {
  readinessByPlayerId: Record<string, boolean>
}

interface GameReadResponseBase {
  teams: TeamState[]
  players: GamePlayerState[]
  lobby: GameLobbyState
  levels: { 1?: LevelOneSnapshot; 2?: LevelTwoSnapshot } & Record<
    string,
    unknown
  >
}

interface ActiveGameReadResponse extends GameReadResponseBase {
  game: Omit<GameSnapshotMetadata, "currentLevel"> & {
    currentLevel: ActiveGameLevel
  }
}

interface CompletedGameReadResponse extends GameReadResponseBase {
  game: Omit<GameSnapshotMetadata, "currentLevel"> & {
    currentLevel: CompletedGameLevel
    completion: GameCompletionState
  }
}

export type GameReadResponse =
  ActiveGameReadResponse | CompletedGameReadResponse

// PATCH /api/v1/games/[gameId]
export interface GameUpdateRequest {
  level?: GameLevel
  name?: string
  expectedRevision?: number
}

export interface GameUpdateResponse {
  gameId: string
  name: string
  level: GameLevel
  createdAt: string
}
