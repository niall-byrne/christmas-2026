// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from "vitest"
import { executeGameScript } from "@/game/api/redis/scripts/execute"
import { playerRemovalVoteCancelScript } from "@/game/api/redis/scripts/playerRemovalVote"
import { GAME_SCRIPT_RESULT } from "@/game/api/redis/scripts/resultCodes"
import { redisKeys } from "@/game/api/redis/redisKeys"
import { PlayerRemovalVoteCancelService } from "@/game/api/services/playerRemovalVoteCancel"

vi.mock("@/game/api/redis/scripts/execute", () => ({
  executeGameScript: vi.fn(),
}))

describe("PlayerRemovalVoteCancelService", () => {
  const TEST_FIXTURES = {
    gameId: "game123",
    targetPlayerId: "target123",
    caller: { gameId: "game123", playerId: "caller123" },
  }

  let result: Awaited<ReturnType<PlayerRemovalVoteCancelService["execute"]>>

  beforeEach(() => {
    vi.restoreAllMocks()
    vi.mocked(executeGameScript).mockResolvedValue([
      GAME_SCRIPT_RESULT.NO_OP,
      "0",
    ])
  })

  describe("when cancellation removes the pending vote", () => {
    beforeEach(async () => {
      result = await new PlayerRemovalVoteCancelService({
        eval: vi.fn(),
      }).execute(TEST_FIXTURES)
    })

    it("reports that the vote is no longer pending", () => {
      expect(result).toEqual({
        targetPlayerId: TEST_FIXTURES.targetPlayerId,
        pending: false,
        approved: false,
      })
      expect(executeGameScript).toHaveBeenCalledWith(
        expect.anything(),
        playerRemovalVoteCancelScript,
        [
          redisKeys.game(TEST_FIXTURES.gameId),
          redisKeys.removePlayerVote(
            TEST_FIXTURES.gameId,
            TEST_FIXTURES.targetPlayerId
          ),
          redisKeys.removePlayerVoteApprovals(
            TEST_FIXTURES.gameId,
            TEST_FIXTURES.targetPlayerId
          ),
        ],
        [TEST_FIXTURES.caller.playerId, TEST_FIXTURES.targetPlayerId]
      )
    })
  })

  describe("when Redis returns an invalid cancellation shape", () => {
    it("rejects missing status fields", async () => {
      vi.mocked(executeGameScript).mockResolvedValue([GAME_SCRIPT_RESULT.NO_OP])

      await expect(
        new PlayerRemovalVoteCancelService({ eval: vi.fn() }).execute(
          TEST_FIXTURES
        )
      ).rejects.toThrow(
        "Redis removal-vote cancellation returned invalid result"
      )
    })

    it("rejects an invalid pending status", async () => {
      vi.mocked(executeGameScript).mockResolvedValue([
        GAME_SCRIPT_RESULT.NO_OP,
        "yes",
      ])

      await expect(
        new PlayerRemovalVoteCancelService({ eval: vi.fn() }).execute(
          TEST_FIXTURES
        )
      ).rejects.toThrow(
        "Redis removal-vote cancellation returned invalid status"
      )
    })
  })

  describe("when cancellation keeps the vote active", () => {
    beforeEach(async () => {
      vi.mocked(executeGameScript).mockResolvedValue([
        GAME_SCRIPT_RESULT.NO_OP,
        1,
      ])
      result = await new PlayerRemovalVoteCancelService({
        eval: vi.fn(),
      }).execute(TEST_FIXTURES)
    })

    it("reports the remaining pending vote", () => {
      expect(result.pending).toBe(true)
      expect(result.approved).toBe(false)
    })
  })
})
