import { beforeEach, describe, expect, it, vi } from "vitest"
import type Redis from "ioredis"
import { Authorization } from "@/game/api/auth"
import { PlayerIdentityService } from "@/game/api/services/playerIdentity"
import { ApiErrorCode } from "@/contracts/game/api/data"

const TEST_INPUT = {
  gameId: "game123",
  request: new Request("http://localhost/api/v1/games/game123/players/me"),
}

describe("PlayerIdentityService", () => {
  let client: Redis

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
    } as unknown as Redis
  })

  describe("when a revision is supplied", () => {
    let error: unknown

    beforeEach(async () => {
      error = await new PlayerIdentityService(client)
        .execute({ ...TEST_INPUT, expectedRevision: 7 })
        .catch((caught) => caught)
    })

    it("rejects the identity request", () => {
      expect(error).toMatchObject({
        error: ApiErrorCode.INVALID_LEVEL,
        statusCode: 400,
      })
    })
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
      vi.mocked(client.hget).mockImplementation(((
        _key: unknown,
        field: unknown
      ) => Promise.resolve(field === "name" ? null : "team123")) as never)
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
