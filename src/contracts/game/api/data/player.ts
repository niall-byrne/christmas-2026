export interface PlayerState {
  playerId: string
  name: string
  ready: boolean
}

export interface PlayerUnassignedState {
  playerId: string
  name: string
  ready: false
}

// POST /api/v1/games/[gameId]/players
export interface PlayerClaimRequest {
  name: string
}

export interface PlayerClaimResponse {
  playerId: string
  name: string
  teamId: string | null
}

// POST /api/v1/games/[gameId]/teams/[teamId]/players
export interface TeamAssignmentResponse {
  playerId: string
  name: string
  teamId: string
  ready: boolean
}

// DELETE /api/v1/games/[gameId]/players
export interface PlayerRemoveSelfResponse {
  message: string
}

// GET /api/v1/games/[gameId]/players/[playerId]/remove-vote
export interface PlayerRemovalVoteStatusResponse {
  targetPlayerId: string
  pending: boolean
  approved: boolean
}

// POST /api/v1/games/[gameId]/players/[playerId]/remove-vote
export interface PlayerRemovalVoteApproveResponse {
  targetPlayerId: string
  approvals: number
  requiredApprovals: number
  pending: boolean
  removed: boolean
  approved: boolean
}

// DELETE /api/v1/games/[gameId]/players/[playerId]/remove-vote
export interface PlayerRemovalVoteCancelResponse {
  targetPlayerId: string
  pending: boolean
  approved: false
}
