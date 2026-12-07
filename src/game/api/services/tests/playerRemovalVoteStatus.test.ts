// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from "vitest"
import { executeGameScript } from "@/game/api/redis/scripts/execute"
import { playerRemovalVoteStatusScript } from "@/game/api/redis/scripts/playerRemovalVote"
import { redisKeys } from "@/game/api/redis/redisKeys"
import { PlayerRemovalVoteStatusService } from "@/game/api/services/playerRemovalVoteStatus"

vi.mock("@/game/api/redis/scripts/execute", () => ({
  executeGameScript: vi.fn(),
}))

describe("PlayerRemovalVoteStatusService", () => {
  const TEST_FIXTURES = {
    gameId: "game123",
    targetPlayerId: "target123",
    caller: { gameId: "game123", playerId: "caller123" },
  }

  const service = new PlayerRemovalVoteStatusService({ eval: vi.fn() })
  let result: Awaited<ReturnType<typeof service.execute>>
  let resultPromise: ReturnType<typeof service.execute>

  beforeEach(() => {
    vi.restoreAllMocks()
  })

  describe("when the caller approved the pending vote", () => {
    beforeEach(async () => {
      vi.mocked(executeGameScript).mockResolvedValue(["1", "1"])
      result = await service.execute(TEST_FIXTURES)
    })

    it("returns pending and approved status", () => {
      expect(result).toEqual({
        targetPlayerId: TEST_FIXTURES.targetPlayerId,
        pending: true,
        approved: true,
      })
      expect(executeGameScript).toHaveBeenCalledWith(
        expect.anything(),
        playerRemovalVoteStatusScript,
        [
          redisKeys.game(TEST_FIXTURES.gameId),
          redisKeys.players(TEST_FIXTURES.gameId),
          redisKeys.gamePlayer(
            TEST_FIXTURES.gameId,
            TEST_FIXTURES.caller.playerId
          ),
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
    })
  })

  describe("when the caller has not approved the pending vote", () => {
    beforeEach(async () => {
      vi.mocked(executeGameScript).mockResolvedValue(["1", "0"])
      result = await service.execute(TEST_FIXTURES)
    })

    it("returns pending without exposing other approvals", () => {
      expect(result).toEqual({
        targetPlayerId: TEST_FIXTURES.targetPlayerId,
        pending: true,
        approved: false,
      })
    })
  })

  describe("when the vote is missing or expired", () => {
    beforeEach(async () => {
      vi.mocked(executeGameScript).mockResolvedValue(["0", "0"])
      result = await service.execute(TEST_FIXTURES)
    })

    it("returns no pending vote or caller approval", () => {
      expect(result).toEqual({
        targetPlayerId: TEST_FIXTURES.targetPlayerId,
        pending: false,
        approved: false,
      })
    })
  })

  describe("when Redis returns an impossible status", () => {
    beforeEach(() => {
      vi.mocked(executeGameScript).mockResolvedValue(["0", "1"])
      resultPromise = service.execute(TEST_FIXTURES)
    })

    it("throws instead of returning an invalid response", async () => {
      await expect(resultPromise).rejects.toThrow(
        "Redis removal-vote status returned inconsistent result"
      )
    })
  })
})
