export interface PlayerState {
  playerId: string
  name: string
  ready: boolean
}

export interface UnassignedPlayerState {
  playerId: string
  name: string
  ready: false
}

// POST /api/v1/games/[gameId]/players
export interface ClaimPlayerRequest {
  name: string
}

export interface ClaimPlayerResponse {
  playerId: string
  name: string
  teamId: string | null
}

// POST /api/v1/games/[gameId]/teams/[teamId]/players
export interface AssignPlayerResponse {
  playerId: string
  name: string
  teamId: string
  ready: boolean
}

// DELETE /api/v1/games/[gameId]/players
export interface RemovePlayerResponse {
  message: string
}

// GET /api/v1/games/[gameId]/players/[playerId]/remove-vote
export interface GetRemovalVoteStatusResponse {
  targetPlayerId: string
  pending: boolean
  approved: boolean
}

// POST /api/v1/games/[gameId]/players/[playerId]/remove-vote
export interface ApproveRemovalVoteResponse {
  targetPlayerId: string
  approvals: number
  requiredApprovals: number
  pending: boolean
  removed: boolean
  approved: boolean
}

// DELETE /api/v1/games/[gameId]/players/[playerId]/remove-vote
export interface CancelRemovalVoteResponse {
  targetPlayerId: string
  pending: boolean
  approved: false
}
