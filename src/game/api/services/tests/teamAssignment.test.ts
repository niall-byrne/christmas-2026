import { beforeEach, describe, expect, it, vi } from "vitest"
import { executeGameScript } from "@/game/api/redis/scripts/execute"
import { GAME_SCRIPT_RESULT } from "@/game/api/redis/scripts/resultCodes"
import { teamAssignmentScript } from "@/game/api/redis/scripts/teamAssignment"
import { redisKeys } from "@/game/api/redis/redisKeys"
import { TeamAssignmentService } from "@/game/api/services/teamAssignment"

vi.mock("@/game/api/redis/scripts/execute", () => ({
  executeGameScript: vi.fn(),
}))

describe("TeamAssignmentService", () => {
  const TEST_FIXTURES = {
    gameId: "game123",
    teamId: "team123",
    player: { gameId: "game123", playerId: "player123" },
    logger: { warn: vi.fn() },
    result: ["Alice", "1"] as Array<string | number>,
  }

  const publishExecute = vi.fn().mockResolvedValue(undefined)
  let result: Awaited<ReturnType<TeamAssignmentService["execute"]>>
  let error: unknown

  beforeEach(() => {
    vi.restoreAllMocks()
    publishExecute.mockClear()
    vi.mocked(executeGameScript).mockResolvedValue(TEST_FIXTURES.result)
  })

  describe("when the player is assigned to a team", () => {
    beforeEach(async () => {
      const service = new TeamAssignmentService(
        { eval: vi.fn(), hget: vi.fn().mockResolvedValue(null) },
        {
          execute: publishExecute,
        }
      )
      result = await service.execute({
        gameId: TEST_FIXTURES.gameId,
        teamId: TEST_FIXTURES.teamId,
        player: TEST_FIXTURES.player,
        logger: TEST_FIXTURES.logger,
      })
    })

    it("returns the assigned player state and publishes the mutation", () => {
      expect(result).toEqual({
        playerId: TEST_FIXTURES.player.playerId,
        name: "Alice",
        teamId: TEST_FIXTURES.teamId,
        ready: true,
      })
      expect(executeGameScript).toHaveBeenCalledWith(
        expect.anything(),
        teamAssignmentScript,
        [
          redisKeys.game(TEST_FIXTURES.gameId),
          redisKeys.team(TEST_FIXTURES.gameId, TEST_FIXTURES.teamId),
          redisKeys.teamPlayers(TEST_FIXTURES.gameId, TEST_FIXTURES.teamId),
          redisKeys.gamePlayer(
            TEST_FIXTURES.gameId,
            TEST_FIXTURES.player.playerId
          ),
          redisKeys.players(TEST_FIXTURES.gameId),
          redisKeys.teams(TEST_FIXTURES.gameId),
          redisKeys.teamNames(TEST_FIXTURES.gameId),
          redisKeys.teamColors(TEST_FIXTURES.gameId),
        ],
        [TEST_FIXTURES.player.playerId, TEST_FIXTURES.teamId, "", ""]
      )
      expect(publishExecute).toHaveBeenCalledWith({
        gameId: TEST_FIXTURES.gameId,
        logger: TEST_FIXTURES.logger,
        result: TEST_FIXTURES.result,
      })
    })
  })

  describe("when the player was already assigned", () => {
    beforeEach(async () => {
      vi.mocked(executeGameScript).mockResolvedValue([
        GAME_SCRIPT_RESULT.NO_OP,
        "Alice",
        "0",
      ])
      result = await new TeamAssignmentService(
        { eval: vi.fn(), hget: vi.fn().mockResolvedValue(null) },
        {
          execute: publishExecute,
        }
      ).execute({
        gameId: TEST_FIXTURES.gameId,
        teamId: TEST_FIXTURES.teamId,
        player: TEST_FIXTURES.player,
        logger: TEST_FIXTURES.logger,
      })
    })

    it("parses the no-op script result offset", () => {
      expect(result.ready).toBe(false)
    })
  })

  describe("when the script result violates its contract", () => {
    beforeEach(async () => {
      vi.mocked(executeGameScript).mockResolvedValue(["Alice", "ready"])
      error = await new TeamAssignmentService(
        { eval: vi.fn(), hget: vi.fn().mockResolvedValue(null) },
        {
          execute: publishExecute,
        }
      )
        .execute({
          gameId: TEST_FIXTURES.gameId,
          teamId: TEST_FIXTURES.teamId,
          player: TEST_FIXTURES.player,
          logger: TEST_FIXTURES.logger,
        })
        .catch((caught) => caught)
    })

    it("rejects a malformed player state", () => {
      expect(error).toMatchObject({
        message: "Player mutation script returned an invalid player state",
      })
    })
  })
})
