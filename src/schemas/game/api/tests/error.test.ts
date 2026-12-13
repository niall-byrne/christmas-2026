import { describe, expect, it } from "vitest"
import { ERROR_MESSAGES } from "@/schemas/game/api/error"
import { ApiErrorCode } from "@/contracts/game/api/data"

describe("ERROR_MESSAGES", () => {
  const EXPECTED_ENTRIES: Array<[ApiErrorCode, string]> = [
    [
      ApiErrorCode.CANNOT_REMOVE_SELF,
      "Cannot remove yourself through a remove-player vote",
    ],
    [ApiErrorCode.GAME_NOT_FOUND, "Game not found"],
    [ApiErrorCode.GAME_NOT_IN_LOBBY, "Game is no longer in the lobby"],
    [ApiErrorCode.GAME_REVISION_CONFLICT, "Game revision conflict"],
    [ApiErrorCode.INCORRECT_GAME_PASSWORD, "Incorrect game password"],
    [ApiErrorCode.INTERNAL_SERVER_ERROR, "Internal server error"],
    [ApiErrorCode.INVALID_BONUS_CARD, "Invalid bonus card"],
    [ApiErrorCode.INVALID_GAME_CARDS, "Invalid cards"],
    [ApiErrorCode.INVALID_GAME_ID, "Invalid game ID"],
    [ApiErrorCode.INVALID_GAME_NAME, "Invalid name"],
    [ApiErrorCode.INVALID_GAME_PASSWORD, "Invalid password"],
    [ApiErrorCode.INVALID_JSON, "Invalid JSON body"],
    [ApiErrorCode.INVALID_EXPECTED_REVISION, "Invalid expected revision"],
    [ApiErrorCode.INVALID_LEVEL, "Invalid level"],
    [ApiErrorCode.INVALID_MESSAGE, "Invalid message"],
    [ApiErrorCode.MESSAGE_SERVICE_UNAVAILABLE, "Message service unavailable"],
    [ApiErrorCode.MESSAGE_TOO_LARGE, "Message request body too large"],
    [ApiErrorCode.INVALID_PLAYER_ID, "Invalid player ID"],
    [ApiErrorCode.INVALID_PLAYER_NAME, "Invalid name"],
    [ApiErrorCode.INVALID_TEAM_COLOUR, "Invalid colour"],
    [ApiErrorCode.INVALID_TEAM_ID, "Invalid team ID"],
    [ApiErrorCode.INVALID_TEAM_NAME, "Invalid name"],
    [ApiErrorCode.LOBBY_CONSENSUS_NOT_MET, "Lobby consensus is not met"],
    [ApiErrorCode.NAME_NOT_AVAILABLE, "Name not available"],
    [ApiErrorCode.PLAYER_IDENTITY_EXISTS, "A player identity already exists"],
    [ApiErrorCode.PLAYER_NOT_ASSIGNED, "Player is not assigned to a team"],
    [ApiErrorCode.PLAYER_NOT_FOUND, "Player not found"],
    [ApiErrorCode.RATE_LIMITED, "Too many requests"],
    [ApiErrorCode.RECIPIENT_NOT_FOUND, "Player not on recipient list"],
    [ApiErrorCode.REMOVE_VOTE_EXPIRED, "Remove-player vote has expired"],
    [ApiErrorCode.TEAM_COLOUR_NOT_AVAILABLE, "Team colour not available"],
    [ApiErrorCode.TEAM_FULL, "Team already full"],
    [ApiErrorCode.TEAMS_LIMIT_REACHED, "Team limit reached"],
    [ApiErrorCode.TEAM_NAME_NOT_AVAILABLE, "Team name not available"],
    [ApiErrorCode.TEAM_NOT_FOUND, "Team not found"],
    [ApiErrorCode.UNAUTHORIZED, "Authentication required"],
    [ApiErrorCode.INVALID_REQUEST, "Invalid request"],
    [ApiErrorCode.ROUND_INACTIVE, "Round is not active"],
    [ApiErrorCode.ROUND_EXPIRED, "Round has expired"],
    [ApiErrorCode.TEAM_NOT_READY, "Team is not ready"],
    [ApiErrorCode.SLOT_OCCUPIED, "Lyric slot is occupied"],
    [ApiErrorCode.NO_ACTIVE_ITEM, "No active lyric"],
    [ApiErrorCode.ACTION_CONFLICT, "Action conflicts with current state"],
    [ApiErrorCode.FORBIDDEN_ACTION, "Action is forbidden"],
    [ApiErrorCode.INVALID_GAME_STATE, "Invalid game state"],
  ].sort((left, right) => left[0].localeCompare(right[0])) as Array<
    [ApiErrorCode, string]
  >

  it("contains all expected error codes and exact human-readable messages", () => {
    expect(Object.keys(ERROR_MESSAGES)).toHaveLength(EXPECTED_ENTRIES.length)

    for (const [code, message] of EXPECTED_ENTRIES) {
      expect(ERROR_MESSAGES[code]).toBe(message)
    }
  })
})
