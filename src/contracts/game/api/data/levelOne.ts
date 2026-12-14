export type LevelOneRoundStatus =
  | "level_instructions"
  | "level_countdown"
  | "level_in_progress"
  | "level_complete"

export interface LevelOneActiveLyric {
  id: string
  title: string
  prompt: string
  drawnAt: string
}

export interface LevelOnePlayerState {
  activeLyric: LevelOneActiveLyric | null
  passedQueue: string[]
  answeredLyricIds: string[]
}

export interface LevelOneSnapshot {
  roundStatus: LevelOneRoundStatus
  roundStartedAt: string | null
  roundEndsAt: string | null
  players: Record<string, LevelOnePlayerState>
  readinessByPlayerId: Record<string, boolean>
  passedLyricsByTeamId: Record<string, string[]>
  passedAnyByTeamId: Record<string, boolean>
  completedAt: string | null
  completionBonusAwardedByTeamId: Record<string, boolean>
}

export interface LevelOneReadyResponse {
  roundStatus: LevelOneRoundStatus
  ready: boolean
  roundStartedAt: string | null
  roundEndsAt: string | null
}

export interface LevelOneNextResponse {
  activeLyric: LevelOneActiveLyric
}

export interface LevelOnePassResponse {
  activeLyric: null
  queuedForPlayerId: string | null
  droppedDuplicate: boolean
}

export interface LevelOneAnswerResponse {
  correct: boolean
  award: number
  teamScore: number
  tier: string | null
}

export interface LevelOneAnswerRequest {
  answer: string
}

export interface LevelOneDoneResponse {
  currentLevel: 2
}
