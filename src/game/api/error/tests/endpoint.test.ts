import { beforeEach, describe, expect, it } from "vitest"
import { ApiErrorCode } from "@/contracts/game/api/data"
import {
  ApiEndpointInvariantError,
  ApiEndpointInvariantReason,
  ApiRouteError,
} from "@/game/api/error/endpoint"

describe("ApiRouteError", () => {
  describe("when no status code is provided", () => {
    let error: ApiRouteError

    beforeEach(() => {
      error = new ApiRouteError(ApiErrorCode.INVALID_JSON)
    })

    it("defaults client-side route errors to HTTP 400", () => {
      expect(error.statusCode).toBe(400)
      expect(error.error).toBe(ApiErrorCode.INVALID_JSON)
    })
  })

  describe("when an explicit status code and message are provided", () => {
    let error: ApiRouteError

    beforeEach(() => {
      error = new ApiRouteError(
        ApiErrorCode.GAME_NOT_FOUND,
        404,
        "Game is missing"
      )
    })

    it("preserves the status code and message", () => {
      expect(error.statusCode).toBe(404)
      expect(error.message).toBe("Game is missing")
    })
  })

  describe("when response headers are provided", () => {
    let error: ApiRouteError

    beforeEach(() => {
      error = new ApiRouteError(ApiErrorCode.RATE_LIMITED, 429, undefined, {
        "Retry-After": "900",
      })
    })

    it("preserves the headers", () => {
      expect(error.statusCode).toBe(429)
      expect(error.headers).toEqual({ "Retry-After": "900" })
    })
  })
})

describe("ApiEndpointInvariantError", () => {
  describe("when the player identity is missing", () => {
    let error: ApiEndpointInvariantError

    beforeEach(() => {
      error = new ApiEndpointInvariantError(
        ApiEndpointInvariantReason.PLAYER_IDENTITY_MISSING
      )
    })

    it("preserves the invariant reason and diagnostic message", () => {
      expect(error).toBeInstanceOf(Error)
      expect(error.name).toBe("ApiEndpointInvariantError")
      expect(error.reason).toBe(
        ApiEndpointInvariantReason.PLAYER_IDENTITY_MISSING
      )
      expect(error.message).toBe("Player authorization was not completed")
    })
  })
})
