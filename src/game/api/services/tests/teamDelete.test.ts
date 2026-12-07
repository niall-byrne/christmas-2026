import { beforeEach, describe, expect, it, vi } from "vitest"
import { executeGameScript } from "@/game/api/redis/scripts/execute"
import { teamDeleteScript } from "@/game/api/redis/scripts/teamDelete"
import { redisKeys } from "@/game/api/redis/redisKeys"
import { TeamDeleteService } from "@/game/api/services/teamDelete"

vi.mock("@/game/api/redis/scripts/execute", () => ({
  executeGameScript: vi.fn(),
}))

describe("TeamDeleteService", () => {
  const TEST_FIXTURES = {
    gameId: "game123",
    teamId: "team123",
    logger: { warn: vi.fn() },
  }

  const hget = vi.fn()
  const publishExecute = vi.fn().mockResolvedValue(undefined)
  let result: Awaited<ReturnType<TeamDeleteService["execute"]>>

  beforeEach(() => {
    vi.restoreAllMocks()
    hget.mockReset()
    hget
      .mockResolvedValueOnce("  Winter   Team ")
      .mockResolvedValueOnce("#AABBCC")
    publishExecute.mockClear()
    vi.mocked(executeGameScript).mockResolvedValue(["1"])
  })

  describe("when the team is deleted", () => {
    beforeEach(async () => {
      result = await new TeamDeleteService(
        { eval: vi.fn(), hget },
        {
          execute: publishExecute,
        }
      ).execute({
        ...TEST_FIXTURES,
        logger: TEST_FIXTURES.logger,
      })
    })

    it("removes its normalized indexes and publishes the state", () => {
      expect(result).toEqual({
        teamId: TEST_FIXTURES.teamId,
        message: "Team deleted",
      })
      expect(executeGameScript).toHaveBeenCalledWith(
        expect.anything(),
        teamDeleteScript,
        [
          redisKeys.game(TEST_FIXTURES.gameId),
          redisKeys.teams(TEST_FIXTURES.gameId),
          redisKeys.teamNames(TEST_FIXTURES.gameId),
          redisKeys.teamColors(TEST_FIXTURES.gameId),
          redisKeys.team(TEST_FIXTURES.gameId, TEST_FIXTURES.teamId),
          redisKeys.teamPlayers(TEST_FIXTURES.gameId, TEST_FIXTURES.teamId),
          redisKeys.playerNames(TEST_FIXTURES.gameId),
        ],
        ["winter team", "#aabbcc", TEST_FIXTURES.teamId]
      )
      expect(publishExecute).toHaveBeenCalledOnce()
    })
  })

  describe("when the team hash is missing", () => {
    beforeEach(async () => {
      hget.mockReset()
      hget.mockResolvedValue(null)
      await new TeamDeleteService(
        { eval: vi.fn(), hget },
        {
          execute: publishExecute,
        }
      ).execute({
        ...TEST_FIXTURES,
        logger: TEST_FIXTURES.logger,
      })
    })

    it("passes empty index values to the atomic deletion script", () => {
      expect(executeGameScript).toHaveBeenCalledWith(
        expect.anything(),
        teamDeleteScript,
        [
          redisKeys.game(TEST_FIXTURES.gameId),
          redisKeys.teams(TEST_FIXTURES.gameId),
          redisKeys.teamNames(TEST_FIXTURES.gameId),
          redisKeys.teamColors(TEST_FIXTURES.gameId),
          redisKeys.team(TEST_FIXTURES.gameId, TEST_FIXTURES.teamId),
          redisKeys.teamPlayers(TEST_FIXTURES.gameId, TEST_FIXTURES.teamId),
          redisKeys.playerNames(TEST_FIXTURES.gameId),
        ],
        ["", "", TEST_FIXTURES.teamId]
      )
    })
  })
})
