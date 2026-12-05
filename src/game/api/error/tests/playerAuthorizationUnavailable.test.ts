import { beforeEach, describe, expect, it } from "vitest"
import { ApiErrorCode } from "@/contracts/game/api/data"
import { PlayerAuthorizationUnavailableError } from "@/game/api/error/playerAuthorizationUnavailable"

describe("PlayerAuthorizationUnavailableError", () => {
  const TEST_FIXTURES = {
    originalError: new Error("Redis connection failed"),
  } as const

  let error: PlayerAuthorizationUnavailableError

  beforeEach(() => {
    error = new PlayerAuthorizationUnavailableError(
      ApiErrorCode.MESSAGE_SERVICE_UNAVAILABLE,
      TEST_FIXTURES.originalError
    )
  })

  it("retains the response code and original error", () => {
    expect(error).toBeInstanceOf(Error)
    expect(error.name).toBe("PlayerAuthorizationUnavailableError")
    expect(error.responseCode).toBe(ApiErrorCode.MESSAGE_SERVICE_UNAVAILABLE)
    expect(error.originalError).toBe(TEST_FIXTURES.originalError)
  })
})
