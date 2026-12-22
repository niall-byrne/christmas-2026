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
  rematch(gameId: string) {
    return `/api/v1/games/${gameId}/rematch`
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
  levelOne(gameId: string) {
    return `/api/v1/games/${gameId}/levels/1`
  },
  levelOneReady(gameId: string) {
    return `${this.levelOne(gameId)}/ready`
  },
  levelOneNext(gameId: string) {
    return `${this.levelOne(gameId)}/next`
  },
  levelOnePass(gameId: string) {
    return `${this.levelOne(gameId)}/pass`
  },
  levelOneAnswer(gameId: string) {
    return `${this.levelOne(gameId)}/answer`
  },
  levelOneDone(gameId: string) {
    return `${this.levelOne(gameId)}/done`
  },
  levelTwo(gameId: string) {
    return `/api/v1/games/${gameId}/levels/2`
  },
  levelTwoRole(gameId: string) {
    return `${this.levelTwo(gameId)}/role`
  },
  levelTwoReady(gameId: string) {
    return `${this.levelTwo(gameId)}/ready`
  },
  levelTwoPlanter(gameId: string) {
    return `${this.levelTwo(gameId)}/planter`
  },
  levelTwoDecorator(gameId: string) {
    return `${this.levelTwo(gameId)}/decorator`
  },
  levelTwoDone(gameId: string) {
    return `${this.levelTwo(gameId)}/done`
  },
}
