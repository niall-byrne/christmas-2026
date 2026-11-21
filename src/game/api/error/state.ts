export enum InvalidGameStateReason {
  COMMITTED_GAME_NOT_FOUND = "COMMITTED_GAME_NOT_FOUND",
  INVALID_GAME_DATA = "INVALID_GAME_DATA",
  INVALID_REDIS_CARD = "INVALID_REDIS_CARD",
  INVALID_REDIS_HASH = "INVALID_REDIS_HASH",
  INVALID_REDIS_PLAYER = "INVALID_REDIS_PLAYER",
  INVALID_REDIS_SNAPSHOT = "INVALID_REDIS_SNAPSHOT",
  INVALID_REDIS_TEAM = "INVALID_REDIS_TEAM",
  INVALID_REDIS_TEAMS = "INVALID_REDIS_TEAMS",
  INVALID_REDIS_UNASSIGNED_PLAYERS = "INVALID_REDIS_UNASSIGNED_PLAYERS",
}

export class InvalidGameStateError extends Error {
  constructor(
    validationMessage: string = InvalidGameStateReason.INVALID_GAME_DATA
  ) {
    super(`Game state validation failed: ${validationMessage}`)
    this.name = "InvalidGameStateError"
    Object.setPrototypeOf(this, InvalidGameStateError.prototype)
  }
}
