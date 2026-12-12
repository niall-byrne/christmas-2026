export interface TeamState {
  teamId: string
  name: string
  color: string
  score: number
}

// POST /api/v1/games/[gameId]/teams
export interface TeamCreateRequest {
  name: string
  color: string
}

export interface TeamCreateResponse {
  teamId: string
  name: string
  color: string
  score: number
}

// PATCH /api/v1/games/[gameId]/teams/[teamId]/score
export interface TeamScoreUpdateRequest {
  delta: number
}

export interface TeamScoreUpdateResponse {
  teamId: string
  score: number
}
