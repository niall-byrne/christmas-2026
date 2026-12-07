import { beforeEach, describe, expect, it, vi } from "vitest"
import { GAME_SCRIPT_RESULT } from "@/game/api/redis/scripts/resultCodes"
import { executeGameScript } from "@/game/api/redis/scripts/execute"
import { teamScoreUpdateScript } from "@/game/api/redis/scripts/teamScoreUpdate"
import { redisKeys } from "@/game/api/redis/redisKeys"
import { TeamScoreUpdateService } from "@/game/api/services/teamScoreUpdate"

vi.mock("@/game/api/redis/scripts/execute", () => ({
  executeGameScript: vi.fn(),
}))

describe("TeamScoreUpdateService", () => {
  const TEST_FIXTURES = {
    gameId: "game123",
    teamId: "team123",
    delta: 3,
    logger: { warn: vi.fn() },
  }

  const publishExecute = vi.fn().mockResolvedValue(undefined)

  beforeEach(() => {
    vi.restoreAllMocks()
    publishExecute.mockClear()
  })

  describe("when the score changes", () => {
    it("returns the new score and publishes the mutation", async () => {
      vi.mocked(executeGameScript).mockResolvedValue(["12"])

      const result = await new TeamScoreUpdateService(
        { eval: vi.fn() },
        {
          execute: publishExecute,
        }
      ).execute({
        ...TEST_FIXTURES,
        logger: TEST_FIXTURES.logger,
      })

      expect(result).toEqual({ teamId: TEST_FIXTURES.teamId, score: 12 })
      expect(executeGameScript).toHaveBeenCalledWith(
        expect.anything(),
        teamScoreUpdateScript,
        [
          redisKeys.game(TEST_FIXTURES.gameId),
          redisKeys.team(TEST_FIXTURES.gameId, TEST_FIXTURES.teamId),
        ],
        [String(TEST_FIXTURES.delta)]
      )
      expect(publishExecute).toHaveBeenCalledOnce()
    })
  })

  describe("when the score update is a no-op", () => {
    it("returns the current score", async () => {
      vi.mocked(executeGameScript).mockResolvedValue([
        GAME_SCRIPT_RESULT.NO_OP,
        12,
      ])

      const result = await new TeamScoreUpdateService(
        { eval: vi.fn() },
        {
          execute: publishExecute,
        }
      ).execute({
        ...TEST_FIXTURES,
        logger: TEST_FIXTURES.logger,
      })

      expect(result.score).toBe(12)
    })
  })

  describe("when the script returns a non-integer score", () => {
    it("throws a score contract error", async () => {
      vi.mocked(executeGameScript).mockResolvedValue(["not-a-score"])

      await expect(
        new TeamScoreUpdateService(
          { eval: vi.fn() },
          {
            execute: publishExecute,
          }
        ).execute({
          ...TEST_FIXTURES,
          logger: TEST_FIXTURES.logger,
        })
      ).rejects.toThrow("Update-score script returned an unexpected score")
    })
  })
})
