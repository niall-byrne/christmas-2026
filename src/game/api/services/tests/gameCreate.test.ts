import { beforeEach, describe, expect, it, vi } from "vitest"
import type { GameApiRedisClient } from "@/game/api/redis/client"
import { GAME_LOBBY_LEVEL } from "@/contracts/game/api/data"
import { GameScriptContractError } from "@/game/api/redis/scripts/errors/gameScriptContract"
import { gameCreateScript } from "@/game/api/redis/scripts/gameCreate"
import { redisKeys } from "@/game/api/redis/redisKeys"
import { GameCreateService } from "@/game/api/services/gameCreate"
import { gameIds } from "@/game/api/services/ids"
import { gamePasswords } from "@/game/api/services/password"
import { GAME_SCRIPT_RESULT } from "@/game/api/redis/scripts/resultCodes"

describe("GameCreateService", () => {
  const TEST_FIXTURES = {
    gameId: "a".repeat(24),
    salt: "test-salt",
    passwordHash: "test-salt:hashed-password",
    requestHeaders: new Headers({
      "x-vercel-forwarded-for": "203.0.113.8",
    }),
    body: {
      name: "Winter Game",
      password: "passphrase",
      bonusCard: "Golden Star",
      cards: [{ recipient: "Alice", identifier: "card-1" }],
    },
  }

  let evalSpy: ReturnType<typeof vi.fn<GameApiRedisClient["eval"]>>
  const rateLimitExecute = vi.fn().mockResolvedValue(undefined)

  beforeEach(() => {
    vi.restoreAllMocks()
    rateLimitExecute.mockClear()
    evalSpy = vi
      .fn<GameApiRedisClient["eval"]>()
      .mockResolvedValue(GAME_SCRIPT_RESULT.SUCCESS)
    vi.spyOn(gameIds, "createGameId").mockReturnValue(TEST_FIXTURES.gameId)
    vi.spyOn(gamePasswords, "createSalt").mockReturnValue(TEST_FIXTURES.salt)
    vi.spyOn(gamePasswords, "hash").mockResolvedValue(
      TEST_FIXTURES.passwordHash
    )
  })

  describe("when Redis creates the game successfully", () => {
    let result: Awaited<ReturnType<GameCreateService["execute"]>>

    beforeEach(async () => {
      result = await new GameCreateService(
        { eval: evalSpy },
        { execute: rateLimitExecute }
      ).execute({
        ...TEST_FIXTURES.body,
        requestHeaders: TEST_FIXTURES.requestHeaders,
      })
    })

    it("returns the new lobby details", () => {
      expect(result).toEqual({
        gameId: TEST_FIXTURES.gameId,
        name: TEST_FIXTURES.body.name,
        level: GAME_LOBBY_LEVEL,
      })
    })

    it("checks the request rate limit before creating the game", () => {
      expect(rateLimitExecute).toHaveBeenCalledWith({
        requestHeaders: TEST_FIXTURES.requestHeaders,
      })
    })

    it("stores the hashed password and serialized card lookup", () => {
      expect(evalSpy).toHaveBeenCalledWith(
        gameCreateScript,
        2,
        redisKeys.game(TEST_FIXTURES.gameId),
        redisKeys.cards(TEST_FIXTURES.gameId),
        expect.any(String),
        expect.any(String)
      )

      const [, , , , gameHash, cardLookup] = evalSpy.mock.calls[0]
      const parsedGameHash = JSON.parse(gameHash)
      expect(parsedGameHash).toEqual({
        name: TEST_FIXTURES.body.name,
        level: String(GAME_LOBBY_LEVEL),
        revision: "1",
        created_at: expect.any(String),
        password_hash: TEST_FIXTURES.passwordHash,
        bonus_card: TEST_FIXTURES.body.bonusCard,
      })
      expect(new Date(parsedGameHash.created_at).toISOString()).toBe(
        parsedGameHash.created_at
      )
      expect(JSON.parse(cardLookup)).toEqual({
        alice: JSON.stringify({
          recipient: TEST_FIXTURES.body.cards[0].recipient,
          identifier: TEST_FIXTURES.body.cards[0].identifier,
        }),
      })
    })
  })

  describe("when Redis returns an unexpected create result", () => {
    let error: unknown

    beforeEach(async () => {
      evalSpy.mockResolvedValue("unexpected")
      error = await new GameCreateService(
        { eval: evalSpy },
        { execute: rateLimitExecute }
      )
        .execute({
          ...TEST_FIXTURES.body,
          requestHeaders: TEST_FIXTURES.requestHeaders,
        })
        .catch((caught) => caught)
    })

    it("throws the create-game script contract error", () => {
      expect(error).toBeInstanceOf(GameScriptContractError)
    })
  })
})
