import type { ApiErrorCode } from "@/contracts/game/api/data"

export class PlayerAuthorizationUnavailableError extends Error {
  constructor(
    readonly responseCode: ApiErrorCode,
    readonly originalError: unknown
  ) {
    super("Player authorization Redis lookup failed")
    this.name = "PlayerAuthorizationUnavailableError"
    Object.setPrototypeOf(this, PlayerAuthorizationUnavailableError.prototype)
  }
}
