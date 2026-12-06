import { beforeEach, describe, expect, it, vi } from "vitest"
import type { GameApiRedisClient } from "@/game/api/redis/client"
import { Authorization } from "@/game/api/auth"
import { PlayerIdentityService } from "@/game/api/services/playerIdentity"
import { ApiErrorCode } from "@/contracts/game/api/data"

const TEST_INPUT = {
  gameId: "game123",
  requestHeaders: new Headers(),
}

describe("PlayerIdentityService", () => {
  let client: Pick<GameApiRedisClient, "exists" | "sismember" | "hget">

  beforeEach(() => {
    vi.restoreAllMocks()
    client = {
      exists: vi.fn().mockResolvedValue(1),
      sismember: vi.fn().mockResolvedValue(1),
      hget: vi
        .fn()
        .mockImplementation((_key: unknown, field: unknown) =>
          Promise.resolve(field === "name" ? "Alice" : "team123")
        ),
    } satisfies Pick<GameApiRedisClient, "exists" | "sismember" | "hget">
  })

  describe("when the player has a canonical name and team", () => {
    let result: unknown

    beforeEach(async () => {
      vi.spyOn(Authorization, "authorizePlayerRequest").mockReturnValue({
        gameId: TEST_INPUT.gameId,
        playerId: "player123",
      })
      result = await new PlayerIdentityService(client).execute(TEST_INPUT)
    })

    it("returns the canonical identity and current team", () => {
      expect(result).toMatchObject({
        name: "Alice",
        teamId: "team123",
        identity: {
          gameId: TEST_INPUT.gameId,
          playerId: "player123",
        },
      })
    })
  })

  describe("when a claimed player has no name", () => {
    let error: unknown

    beforeEach(async () => {
      vi.spyOn(Authorization, "authorizePlayerRequest").mockReturnValue({
        gameId: TEST_INPUT.gameId,
        playerId: "player123",
      })
      vi.mocked(client.hget)
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce("team123")
      error = await new PlayerIdentityService(client)
        .execute(TEST_INPUT)
        .catch((caught) => caught)
    })

    it("returns internal server error", () => {
      expect(error).toMatchObject({
        error: ApiErrorCode.INTERNAL_SERVER_ERROR,
        statusCode: 500,
      })
    })
  })

  describe("when the game is unknown", () => {
    let error: unknown

    beforeEach(async () => {
      vi.mocked(client.exists).mockResolvedValue(0)
      error = await new PlayerIdentityService(client)
        .execute(TEST_INPUT)
        .catch((caught) => caught)
    })

    it("rejects the identity request as not found", () => {
      expect(error).toMatchObject({
        error: ApiErrorCode.GAME_NOT_FOUND,
        statusCode: 404,
      })
    })
  })
})
