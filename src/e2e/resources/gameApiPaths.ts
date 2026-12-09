export const gameApiPaths = {
  player(gameId: string) {
    return `/api/v1/games/${gameId}/players`
  },
  ready(gameId: string) {
    return `/api/v1/games/${gameId}/players/ready`
  },
  message(gameId: string) {
    return `/api/v1/games/${gameId}/messages`
  },
  team(gameId: string, teamId: string) {
    return `/api/v1/games/${gameId}/teams/${teamId}`
  },
  teamPlayers(gameId: string, teamId: string) {
    return `/api/v1/games/${gameId}/teams/${teamId}/players`
  },
  removeVote(gameId: string, playerId: string) {
    return `/api/v1/games/${gameId}/players/${playerId}/remove-vote`
  },
}
