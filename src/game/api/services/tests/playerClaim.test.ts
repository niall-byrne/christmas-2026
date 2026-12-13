import { beforeEach, describe, expect, it, vi } from "vitest"
import type { GameApiRedisClient } from "@/game/api/redis/client"
import { AuthorizationErrorReason } from "@/contracts/game/api/auth"
import { ApiErrorCode } from "@/contracts/game/api/data"
import { Authorization } from "@/game/api/auth"
import { AuthorizationError } from "@/game/api/error/auth"
import { executeGameScript } from "@/game/api/redis/scripts/execute"
import { playerClaimScript } from "@/game/api/redis/scripts/playerClaim"
import { redisKeys } from "@/game/api/redis/redisKeys"
import { PlayerClaimService } from "@/game/api/services/playerClaim"
import { gameIds } from "@/game/api/services/ids"
import { GameScriptContractErrorCode } from "@/contracts/game/api/data/gameScript"
import { GameScriptContractError } from "@/game/api/redis/scripts/errors/gameScriptContract"

vi.mock("@/game/api/redis/scripts/execute", () => ({
  executeGameScript: vi.fn(),
}))

describe("PlayerClaimService", () => {
  const TEST_FIXTURES = {
    gameId: "game123",
    playerId: "player123",
    requestHeaders: new Headers(),
    name: "Alice",
    logger: { warn: vi.fn() },
  }

  const hget = vi.fn()
  const sismember = vi.fn()
  const client = {
    eval: vi.fn(),
    hget,
    sismember,
  } satisfies Pick<GameApiRedisClient, "eval" | "hget" | "sismember">
  const publishExecute = vi.fn().mockResolvedValue(undefined)
  let result: Awaited<ReturnType<PlayerClaimService["execute"]>>
  let error: unknown

  beforeEach(() => {
    vi.restoreAllMocks()
    hget.mockReset()
    sismember.mockReset()
    publishExecute.mockClear()
    vi.spyOn(gameIds, "createEntityId").mockReturnValue(TEST_FIXTURES.playerId)
    vi.mocked(executeGameScript).mockResolvedValue([
      TEST_FIXTURES.playerId,
      TEST_FIXTURES.name,
      "0",
    ])
  })

  describe("when the request already has a matching claimed player", () => {
    beforeEach(async () => {
      vi.spyOn(Authorization, "authorizePlayerRequest").mockReturnValue({
        gameId: TEST_FIXTURES.gameId,
        playerId: TEST_FIXTURES.playerId,
      })
      hget.mockImplementation((_key: string, field: string) =>
        Promise.resolve(field === "name" ? "Alice" : "team456")
      )
      sismember.mockResolvedValue(1)

      result = await new PlayerClaimService(client, {
        execute: publishExecute,
      }).execute({
        gameId: TEST_FIXTURES.gameId,
        name: " Alice ",
        requestHeaders: TEST_FIXTURES.requestHeaders,
        logger: TEST_FIXTURES.logger,
      })
    })

    it("returns the existing identity without creating another player", () => {
      expect(result).toEqual({
        created: false,
        claim: {
          playerId: TEST_FIXTURES.playerId,
          name: "Alice",
          teamId: "team456",
        },
      })
      expect(executeGameScript).not.toHaveBeenCalled()
    })
  })

  describe("when the existing identity has another name", () => {
    beforeEach(async () => {
      vi.spyOn(Authorization, "authorizePlayerRequest").mockReturnValue({
        gameId: TEST_FIXTURES.gameId,
        playerId: TEST_FIXTURES.playerId,
      })
      hget.mockResolvedValue("Bob")
      sismember.mockResolvedValue(1)

      error = await new PlayerClaimService(client, {
        execute: publishExecute,
      })
        .execute({
          gameId: TEST_FIXTURES.gameId,
          name: TEST_FIXTURES.name,
          requestHeaders: TEST_FIXTURES.requestHeaders,
          logger: TEST_FIXTURES.logger,
        })
        .catch((caught) => caught)
    })

    it("rejects claiming the same session under a different name", () => {
      expect(error).toMatchObject({
        error: ApiErrorCode.PLAYER_IDENTITY_EXISTS,
        statusCode: 409,
      })
    })
  })

  describe("when the existing identity has no team", () => {
    beforeEach(async () => {
      vi.spyOn(Authorization, "authorizePlayerRequest").mockReturnValue({
        gameId: TEST_FIXTURES.gameId,
        playerId: TEST_FIXTURES.playerId,
      })
      hget.mockImplementation((_key: string, field: string) =>
        Promise.resolve(field === "name" ? TEST_FIXTURES.name : null)
      )
      sismember.mockResolvedValue(1)

      result = await new PlayerClaimService(client, {
        execute: publishExecute,
      }).execute({
        gameId: TEST_FIXTURES.gameId,
        name: TEST_FIXTURES.name,
        requestHeaders: TEST_FIXTURES.requestHeaders,
        logger: TEST_FIXTURES.logger,
      })
    })

    it("returns a null team for the existing claim", () => {
      expect(result).toEqual({
        created: false,
        claim: {
          playerId: TEST_FIXTURES.playerId,
          name: TEST_FIXTURES.name,
          teamId: null,
        },
      })
    })
  })

  describe("when Redis returns an inconsistent claim contract", () => {
    function arrangeUnauthorizedContract(result: unknown[]) {
      vi.mocked(executeGameScript).mockResolvedValue(
        result as (string | number)[]
      )
      vi.spyOn(Authorization, "authorizePlayerRequest").mockImplementation(
        () => {
          throw new AuthorizationError(AuthorizationErrorReason.MISSING_COOKIE)
        }
      )
    }

    describe("with a player ID mismatch", () => {
      let error: unknown
      beforeEach(async () => {
        arrangeUnauthorizedContract(["different-id", TEST_FIXTURES.name, "0"])
        error = await new PlayerClaimService(client, {
          execute: publishExecute,
        })
          .execute({
            gameId: TEST_FIXTURES.gameId,
            name: TEST_FIXTURES.name,
            requestHeaders: TEST_FIXTURES.requestHeaders,
            logger: TEST_FIXTURES.logger,
          })
          .catch((caught) => caught)
      })
      it("rejects the mismatched player ID", () => {
        expect(error).toBeInstanceOf(GameScriptContractError)
        expect(error).toMatchObject({
          code: GameScriptContractErrorCode.ADD_PLAYER_ID,
        })
      })
    })

    describe("with a missing player name", () => {
      let error: unknown
      beforeEach(async () => {
        arrangeUnauthorizedContract([TEST_FIXTURES.playerId, null, "0"])
        error = await new PlayerClaimService(client, {
          execute: publishExecute,
        })
          .execute({
            gameId: TEST_FIXTURES.gameId,
            name: TEST_FIXTURES.name,
            requestHeaders: TEST_FIXTURES.requestHeaders,
            logger: TEST_FIXTURES.logger,
          })
          .catch((caught) => caught)
      })
      it("rejects the missing player name", () => {
        expect(error).toBeInstanceOf(GameScriptContractError)
        expect(error).toMatchObject({
          code: GameScriptContractErrorCode.ADD_PLAYER_NAME,
        })
      })
    })

    describe("with a ready-status contract violation", () => {
      let error: unknown
      beforeEach(async () => {
        arrangeUnauthorizedContract([
          TEST_FIXTURES.playerId,
          TEST_FIXTURES.name,
          "1",
        ])
        error = await new PlayerClaimService(client, {
          execute: publishExecute,
        })
          .execute({
            gameId: TEST_FIXTURES.gameId,
            name: TEST_FIXTURES.name,
            requestHeaders: TEST_FIXTURES.requestHeaders,
            logger: TEST_FIXTURES.logger,
          })
          .catch((caught) => caught)
      })
      it("rejects the ready-status violation", () => {
        expect(error).toBeInstanceOf(GameScriptContractError)
        expect(error).toMatchObject({
          code: GameScriptContractErrorCode.ADD_PLAYER_READY_STATUS,
        })
      })
    })
  })

  describe("when the request has no reusable claimed identity", () => {
    beforeEach(async () => {
      vi.spyOn(Authorization, "authorizePlayerRequest").mockImplementation(
        () => {
          throw new AuthorizationError(AuthorizationErrorReason.MISSING_COOKIE)
        }
      )

      result = await new PlayerClaimService(client, {
        execute: publishExecute,
      }).execute({
        gameId: TEST_FIXTURES.gameId,
        name: TEST_FIXTURES.name,
        requestHeaders: TEST_FIXTURES.requestHeaders,
        logger: TEST_FIXTURES.logger,
      })
    })

    it("creates and publishes a new player claim", () => {
      expect(result).toEqual({
        created: true,
        claim: {
          playerId: TEST_FIXTURES.playerId,
          name: TEST_FIXTURES.name,
          teamId: null,
        },
      })
      expect(executeGameScript).toHaveBeenCalledWith(
        expect.anything(),
        playerClaimScript,
        [
          redisKeys.game(TEST_FIXTURES.gameId),
          redisKeys.cards(TEST_FIXTURES.gameId),
          redisKeys.playerNames(TEST_FIXTURES.gameId),
          redisKeys.players(TEST_FIXTURES.gameId),
          redisKeys.gamePlayer(TEST_FIXTURES.gameId, TEST_FIXTURES.playerId),
        ],
        ["alice", TEST_FIXTURES.playerId, TEST_FIXTURES.name]
      )
      expect(publishExecute).toHaveBeenCalledOnce()
    })
  })
})
