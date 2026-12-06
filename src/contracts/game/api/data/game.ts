import type { CardState } from "@/contracts/game/api/data/card"
import type { TeamState } from "@/contracts/game/api/data/team"
import type { UnassignedPlayerState } from "@/contracts/game/api/data/player"

type LessThan<
  N extends number,
  Acc extends unknown[] = [],
> = Acc["length"] extends N ? Acc[number] : LessThan<N, [...Acc, Acc["length"]]>

export const GAME_LOBBY_LEVEL = 0 as const
export const GAME_COMPLETE_LEVEL = 5 as const
export const GAME_COMPLETE_TTL_SECONDS = 86_400 as const

export type ActiveGameLevel = LessThan<typeof GAME_COMPLETE_LEVEL>
export type CompletedGameLevel = typeof GAME_COMPLETE_LEVEL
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

// GET /api/v1/games/[gameId]
interface BaseGameResponse {
  gameId: string
  name: string
  revision: number
  createdAt: string
  recipients: string[]
  teams: TeamState[]
  unassignedPlayers: UnassignedPlayerState[]
}

export type GameReadResponse =
  | (BaseGameResponse & {
      level: ActiveGameLevel
    })
  | (BaseGameResponse & {
      level: CompletedGameLevel
      bonusCard: string
      cards: CardState[]
    })

// POST /api/v1/games/[gameId]/join
export interface GameJoinRequest {
  password: string
}

export interface GameJoinResponse {
  gameId: string
}

// PATCH /api/v1/games/[gameId]
export interface GameUpdateRequest {
  level?: GameLevel
  name?: string
}

export interface GameUpdateResponse {
  gameId: string
  name: string
  level: GameLevel
  createdAt: string
}
