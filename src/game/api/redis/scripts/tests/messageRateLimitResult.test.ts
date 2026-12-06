// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest"
import { ApiErrorCode } from "@/contracts/game/api/data"
import { ApiRouteError } from "@/game/api/error/endpoint"
import { messageRateLimitResultParse } from "@/game/api/redis/scripts/messageRateLimitResult"
import { GAME_SCRIPT_RESULT } from "@/game/api/redis/scripts/resultCodes"

describe("messageRateLimitResultParse", () => {
  const TEST_FIXTURES = {
    senderResult: [GAME_SCRIPT_RESULT.SUCCESS, "Alice", "", "", ""],
    assignedSenderResult: [
      GAME_SCRIPT_RESULT.SUCCESS,
      "Alice",
      "team-1234567890123456789012",
      "Reindeer",
      "#aabbcc",
    ],
  } as const

  describe("when Redis returns valid sender data", () => {
    let unassignedSender: ReturnType<typeof messageRateLimitResultParse>
    let assignedSender: ReturnType<typeof messageRateLimitResultParse>

    beforeEach(() => {
      unassignedSender = messageRateLimitResultParse(TEST_FIXTURES.senderResult)
      assignedSender = messageRateLimitResultParse(
        TEST_FIXTURES.assignedSenderResult
      )
    })

    it("normalizes empty team values to null", () => {
      expect(unassignedSender).toEqual({
        name: "Alice",
        teamId: null,
        teamName: null,
        teamColor: null,
      })
    })

    it("returns assigned team values", () => {
      expect(assignedSender).toEqual({
        name: "Alice",
        teamId: "team-1234567890123456789012",
        teamName: "Reindeer",
        teamColor: "#aabbcc",
      })
    })
  })

  describe("when Redis returns a game-not-found result", () => {
    let caughtError: unknown

    beforeEach(() => {
      try {
        messageRateLimitResultParse([ApiErrorCode.GAME_NOT_FOUND])
      } catch (error) {
        caughtError = error
      }
    })

    it("throws a not-found API route error", () => {
      expect(caughtError).toBeInstanceOf(ApiRouteError)
      expect(caughtError).toMatchObject({
        error: ApiErrorCode.GAME_NOT_FOUND,
        statusCode: 404,
      })
    })
  })

  describe("when Redis returns a rate-limited result", () => {
    let caughtError: unknown

    beforeEach(() => {
      try {
        messageRateLimitResultParse([ApiErrorCode.RATE_LIMITED, 1_500])
      } catch (error) {
        caughtError = error
      }
    })

    it("includes the rounded Retry-After header", () => {
      expect(caughtError).toBeInstanceOf(ApiRouteError)
      expect(caughtError).toMatchObject({
        error: ApiErrorCode.RATE_LIMITED,
        statusCode: 429,
        headers: { "Retry-After": "2" },
      })
    })
  })

  describe("when Redis returns malformed sender metadata", () => {
    let caughtError: unknown

    beforeEach(() => {
      try {
        messageRateLimitResultParse([GAME_SCRIPT_RESULT.SUCCESS, "Alice"])
      } catch (error) {
        caughtError = error
      }
    })

    it("throws an internal result error", () => {
      expect(caughtError).toBeInstanceOf(Error)
      expect(caughtError).toMatchObject({
        message: "Redis message script returned invalid sender data",
      })
    })
  })
})
