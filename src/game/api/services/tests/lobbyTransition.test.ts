import { beforeEach, describe, expect, it, vi } from "vitest"
import type Redis from "ioredis"
import { Authorization } from "@/game/api/auth"
import { LobbyTransitionService } from "@/game/api/services/lobbyTransition"
import { ApiErrorCode } from "@/contracts/game/api/data"

vi.mock("@/game/api/redis/scripts/execute", () => ({
  executeGameScript: vi.fn(),
}))

const TEST_INPUT = {
  gameId: "game123",
  request: new Request("http://localhost/api/v1/games/game123", {
    method: "PATCH",
  }),
}

describe("LobbyTransitionService", () => {
  let client: Redis

  beforeEach(() => {
    vi.restoreAllMocks()
    client = {
      exists: vi.fn().mockResolvedValue(1),
      sismember: vi.fn().mockResolvedValue(1),
    } as unknown as Redis
  })

  describe("when expectedRevision is missing", () => {
    let error: unknown

    beforeEach(async () => {
      error = await new LobbyTransitionService(client)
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
      error = await new LobbyTransitionService(client)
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
      error = await new LobbyTransitionService(client)
        .execute({ ...TEST_INPUT, expectedRevision: 7 })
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
