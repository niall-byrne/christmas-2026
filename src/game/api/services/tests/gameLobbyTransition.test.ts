import { beforeEach, describe, expect, it, vi } from "vitest"
import type { GameApiRedisClient } from "@/game/api/redis/client"
import { Authorization } from "@/game/api/auth"
import { GameLobbyTransitionService } from "@/game/api/services/gameLobbyTransition"
import { ApiErrorCode } from "@/contracts/game/api/data"
import { AuthorizationErrorReason } from "@/contracts/game/api/auth"
import { AuthorizationError } from "@/game/api/error/auth"
import { executeGameScript } from "@/game/api/redis/scripts/execute"
import { gameLobbyTransitionScript } from "@/game/api/redis/scripts/gameLobbyTransition"
import { redisKeys } from "@/game/api/redis/redisKeys"

vi.mock("@/game/api/redis/scripts/execute", () => ({
  executeGameScript: vi.fn(),
}))

const TEST_INPUT = {
  gameId: "game123",
  expectedRevision: undefined,
  requestHeaders: new Headers(),
  logger: { warn: vi.fn() },
}

describe("GameLobbyTransitionService", () => {
  let client: Pick<
    GameApiRedisClient,
    "eval" | "exists" | "sismember" | "hgetall"
  >

  beforeEach(() => {
    vi.restoreAllMocks()
    vi.mocked(executeGameScript).mockResolvedValue(["1"])
    client = {
      exists: vi.fn().mockResolvedValue(1),
      sismember: vi.fn().mockResolvedValue(1),
      eval: vi.fn(),
      hgetall: vi.fn().mockResolvedValue({
        name: "Winter Game",
        level: "1",
        created_at: "2026-12-01T00:00:00.000Z",
      }),
    } satisfies Pick<
      GameApiRedisClient,
      "eval" | "exists" | "sismember" | "hgetall"
    >
  })

  describe("when the player starts the lobby", () => {
    it("returns the authorized identity and updated game details", async () => {
      const expectedRevision = 7
      vi.spyOn(Authorization, "authorizePlayerRequest").mockReturnValue({
        gameId: TEST_INPUT.gameId,
        playerId: "player123",
      })
      const publishState = { execute: vi.fn().mockResolvedValue(undefined) }

      const result = await new GameLobbyTransitionService(
        client,
        publishState
      ).execute({
        ...TEST_INPUT,
        expectedRevision,
      })

      expect(result).toEqual({
        identity: {
          gameId: TEST_INPUT.gameId,
          playerId: "player123",
        },
        game: {
          name: "Winter Game",
          level: 1,
          createdAt: "2026-12-01T00:00:00.000Z",
        },
      })
      expect(executeGameScript).toHaveBeenCalledWith(
        expect.anything(),
        gameLobbyTransitionScript,
        [
          redisKeys.game(TEST_INPUT.gameId),
          redisKeys.teams(TEST_INPUT.gameId),
          redisKeys.players(TEST_INPUT.gameId),
        ],
        [
          String(expectedRevision),
          redisKeys.teamPrefix(TEST_INPUT.gameId),
          redisKeys.teamPlayersSuffix,
        ]
      )
      expect(publishState.execute).toHaveBeenCalledWith({
        gameId: TEST_INPUT.gameId,
        logger: TEST_INPUT.logger,
        result: ["1"],
      })
    })
  })

  describe("when the player cookie is missing", () => {
    let error: unknown
    beforeEach(async () => {
      vi.spyOn(Authorization, "authorizePlayerRequest").mockImplementation(
        () => {
          throw new AuthorizationError(AuthorizationErrorReason.MISSING_COOKIE)
        }
      )

      error = await new GameLobbyTransitionService(client, {
        execute: vi.fn().mockResolvedValue(undefined),
      })
        .execute({
          ...TEST_INPUT,
          expectedRevision: 7,
        })
        .catch((caught) => caught)
    })

    it("rejects the lobby start as unauthorized", () => {
      expect(error).toMatchObject({
        error: ApiErrorCode.UNAUTHORIZED,
        statusCode: 401,
      })
    })
  })

  describe("when Redis omits refreshed game metadata", () => {
    let result: unknown
    beforeEach(async () => {
      vi.spyOn(Authorization, "authorizePlayerRequest").mockReturnValue({
        gameId: TEST_INPUT.gameId,
        playerId: "player123",
      })
      vi.mocked(client.hgetall).mockResolvedValue({})

      result = await new GameLobbyTransitionService(client, {
        execute: vi.fn().mockResolvedValue(undefined),
      }).execute({
        ...TEST_INPUT,
        expectedRevision: 7,
      })
    })

    it("uses safe defaults in the returned game details", () => {
      expect(result).toMatchObject({
        game: { name: "", level: 1, createdAt: expect.any(String) },
      })
    })
  })

  describe("when expectedRevision is missing", () => {
    let error: unknown

    beforeEach(async () => {
      error = await new GameLobbyTransitionService(client, {
        execute: vi.fn().mockResolvedValue(undefined),
      })
        .execute(TEST_INPUT)
        .catch((caught) => caught)
    })

    it("rejects the lobby start as invalid revision", () => {
      expect(error).toMatchObject({
        error: ApiErrorCode.INVALID_EXPECTED_REVISION,
        statusCode: 400,
      })
    })
  })

  describe("when expectedRevision is unsafe", () => {
    let error: unknown

    beforeEach(async () => {
      error = await new GameLobbyTransitionService(client, {
        execute: vi.fn().mockResolvedValue(undefined),
      })
        .execute({
          ...TEST_INPUT,
          expectedRevision: Number.MAX_SAFE_INTEGER + 1,
        })
        .catch((caught) => caught)
    })

    it("rejects the lobby start as invalid revision", () => {
      expect(error).toMatchObject({
        error: ApiErrorCode.INVALID_EXPECTED_REVISION,
        statusCode: 400,
      })
    })
  })

  describe("when the player identity is not claimed", () => {
    let error: unknown

    beforeEach(async () => {
      vi.spyOn(Authorization, "authorizePlayerRequest").mockReturnValue({
        gameId: TEST_INPUT.gameId,
        playerId: "player123",
      })
      vi.mocked(client.sismember).mockResolvedValue(0)
      error = await new GameLobbyTransitionService(client, {
        execute: vi.fn().mockResolvedValue(undefined),
      })
        .execute({
          ...TEST_INPUT,
          expectedRevision: 7,
        })
        .catch((caught) => caught)
    })

    it("rejects the lobby start as unauthorized", () => {
      expect(error).toMatchObject({
        error: ApiErrorCode.UNAUTHORIZED,
        statusCode: 401,
      })
    })
  })
})
