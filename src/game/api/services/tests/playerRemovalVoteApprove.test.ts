// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from "vitest"
import { executeGameScript } from "@/game/api/redis/scripts/execute"
import { playerRemovalVoteApproveScript } from "@/game/api/redis/scripts/playerRemovalVote"
import { GAME_SCRIPT_RESULT } from "@/game/api/redis/scripts/resultCodes"
import { redisKeys } from "@/game/api/redis/redisKeys"
import { PlayerRemovalVoteApproveService } from "@/game/api/services/playerRemovalVoteApprove"

vi.mock("@/game/api/redis/scripts/execute", () => ({
  executeGameScript: vi.fn(),
}))

describe("PlayerRemovalVoteApproveService", () => {
  const TEST_FIXTURES = {
    gameId: "game123",
    targetPlayerId: "target123",
    caller: { gameId: "game123", playerId: "caller123" },
    logger: { warn: vi.fn() },
  }

  const publishExecute = vi.fn().mockResolvedValue(undefined)
  let result: Awaited<ReturnType<PlayerRemovalVoteApproveService["execute"]>>

  beforeEach(() => {
    vi.restoreAllMocks()
    publishExecute.mockClear()
  })

  describe("when the vote reaches the removal threshold", () => {
    beforeEach(async () => {
      vi.mocked(executeGameScript).mockResolvedValue(["2", "2", "1"])
      result = await new PlayerRemovalVoteApproveService(
        { eval: vi.fn() },
        {
          execute: publishExecute,
        }
      ).execute({
        ...TEST_FIXTURES,
        logger: TEST_FIXTURES.logger,
      })
    })

    it("returns the completed decision and publishes the state change", () => {
      expect(result).toEqual({
        targetPlayerId: TEST_FIXTURES.targetPlayerId,
        approvals: 2,
        requiredApprovals: 2,
        pending: false,
        removed: true,
        approved: false,
      })
      expect(executeGameScript).toHaveBeenCalledWith(
        expect.anything(),
        playerRemovalVoteApproveScript,
        [
          redisKeys.game(TEST_FIXTURES.gameId),
          redisKeys.players(TEST_FIXTURES.gameId),
          redisKeys.playerNames(TEST_FIXTURES.gameId),
          redisKeys.gamePlayer(
            TEST_FIXTURES.gameId,
            TEST_FIXTURES.targetPlayerId
          ),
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
      expect(publishExecute).toHaveBeenCalledOnce()
    })
  })

  describe("when the vote is still pending", () => {
    beforeEach(async () => {
      vi.mocked(executeGameScript).mockResolvedValue([
        GAME_SCRIPT_RESULT.NO_OP,
        "1",
        "2",
      ])
      result = await new PlayerRemovalVoteApproveService(
        { eval: vi.fn() },
        {
          execute: publishExecute,
        }
      ).execute({
        ...TEST_FIXTURES,
        logger: TEST_FIXTURES.logger,
      })
    })

    it("returns the current approvals without publishing a state change", () => {
      expect(result).toEqual({
        targetPlayerId: TEST_FIXTURES.targetPlayerId,
        approvals: 1,
        requiredApprovals: 2,
        pending: true,
        removed: false,
        approved: true,
      })
      expect(executeGameScript).toHaveBeenCalledWith(
        expect.anything(),
        playerRemovalVoteApproveScript,
        [
          redisKeys.game(TEST_FIXTURES.gameId),
          redisKeys.players(TEST_FIXTURES.gameId),
          redisKeys.playerNames(TEST_FIXTURES.gameId),
          redisKeys.gamePlayer(
            TEST_FIXTURES.gameId,
            TEST_FIXTURES.targetPlayerId
          ),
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
      expect(publishExecute).not.toHaveBeenCalled()
    })
  })
})
