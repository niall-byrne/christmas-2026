import { beforeEach, describe, expect, it, vi } from "vitest"
import type { GameApiRedisClient } from "@/game/api/redis/client"
import { ApiErrorCode } from "@/contracts/game/api/data"
import { GameJoinService } from "@/game/api/services/gameJoin"
import { gamePasswords } from "@/game/api/services/password"

describe("GameJoinService", () => {
  const TEST_FIXTURES = {
    gameId: "a".repeat(24),
    password: "passphrase",
    requestHeaders: new Headers({
      "x-vercel-forwarded-for": "203.0.113.8",
    }),
  }

  let hgetSpy: ReturnType<typeof vi.fn<GameApiRedisClient["hget"]>>
  const rateLimitExecute = vi.fn().mockResolvedValue(undefined)

  beforeEach(() => {
    vi.restoreAllMocks()
    rateLimitExecute.mockClear()
    hgetSpy = vi
      .fn<GameApiRedisClient["hget"]>()
      .mockResolvedValue("stored-hash")
    vi.spyOn(gamePasswords, "verify").mockResolvedValue(true)
  })

  describe("when the password matches the stored game password", () => {
    let result: Awaited<ReturnType<GameJoinService["execute"]>>

    beforeEach(async () => {
      result = await new GameJoinService(
        { hget: hgetSpy },
        { execute: rateLimitExecute }
      ).execute(TEST_FIXTURES)
    })

    it("returns the joined game identifier", () => {
      expect(result).toEqual({ gameId: TEST_FIXTURES.gameId })
    })

    it("checks rate limits before reading the game password", () => {
      expect(rateLimitExecute).toHaveBeenCalledWith({
        requestHeaders: TEST_FIXTURES.requestHeaders,
      })
      expect(hgetSpy).toHaveBeenCalledOnce()
    })
  })

  describe("when the game does not exist", () => {
    let error: unknown

    beforeEach(async () => {
      hgetSpy.mockResolvedValue(null)
      error = await new GameJoinService(
        { hget: hgetSpy },
        {
          execute: rateLimitExecute,
        }
      )
        .execute(TEST_FIXTURES)
        .catch((caught) => caught)
    })

    it("returns a game not found error without verifying the password", () => {
      expect(error).toMatchObject({
        error: ApiErrorCode.GAME_NOT_FOUND,
        statusCode: 404,
      })
      expect(gamePasswords.verify).not.toHaveBeenCalled()
    })
  })

  describe("when the password does not match", () => {
    let error: unknown

    beforeEach(async () => {
      vi.mocked(gamePasswords.verify).mockResolvedValue(false)
      error = await new GameJoinService(
        { hget: hgetSpy },
        {
          execute: rateLimitExecute,
        }
      )
        .execute(TEST_FIXTURES)
        .catch((caught) => caught)
    })

    it("rejects the join with an incorrect password error", () => {
      expect(error).toMatchObject({
        error: ApiErrorCode.INCORRECT_GAME_PASSWORD,
        statusCode: 401,
      })
    })
  })
})
