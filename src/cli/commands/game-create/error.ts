import { CliBaseError } from "@/cli/lib/error/bases/cliBaseError"

export class GameCreateResponseError extends CliBaseError {
  static missingGameId(): GameCreateResponseError {
    return new GameCreateResponseError(
      "The API response did not contain a game ID"
    )
  }

  static invalidGameId(): GameCreateResponseError {
    return new GameCreateResponseError(
      "The API response contained an invalid game ID"
    )
  }
}
