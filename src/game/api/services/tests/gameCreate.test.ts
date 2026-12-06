import { beforeEach, describe, expect, it, vi } from "vitest"
import type { GameApiRedisClient } from "@/game/api/redis/client"
import { GAME_LOBBY_LEVEL } from "@/contracts/game/api/data"
import { GameScriptContractError } from "@/game/api/redis/scripts/errors/gameScriptContract"
import { GameCreateService } from "@/game/api/services/gameCreate"
import { gameIds } from "@/game/api/services/ids"
import { gamePasswords } from "@/game/api/services/password"
import { cardEntrySerialize } from "@/game/api/services/card"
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
      const [script, keyCount, gameKey, cardsKey, gameHash, cardLookup] =
        evalSpy.mock.calls[0]
      expect(script).toContain("HSET")
      expect(keyCount).toBe(2)
      expect(gameKey).toContain(TEST_FIXTURES.gameId)
      expect(cardsKey).toContain(TEST_FIXTURES.gameId)
      expect(JSON.parse(gameHash)).toMatchObject({
        name: TEST_FIXTURES.body.name,
        password_hash: TEST_FIXTURES.passwordHash,
        level: String(GAME_LOBBY_LEVEL),
      })
      expect(JSON.parse(cardLookup)).toEqual({
        alice: cardEntrySerialize("Alice", "card-1"),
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
