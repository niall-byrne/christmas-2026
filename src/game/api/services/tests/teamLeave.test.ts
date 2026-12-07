import { beforeEach, describe, expect, it, vi } from "vitest"
import { executeGameScript } from "@/game/api/redis/scripts/execute"
import { GAME_SCRIPT_RESULT } from "@/game/api/redis/scripts/resultCodes"
import { redisKeys } from "@/game/api/redis/redisKeys"
import { teamLeaveScript } from "@/game/api/redis/scripts/teamLeave"
import { TeamLeaveService } from "@/game/api/services/teamLeave"

vi.mock("@/game/api/redis/scripts/execute", () => ({
  executeGameScript: vi.fn(),
}))

describe("TeamLeaveService", () => {
  const TEST_FIXTURES = {
    gameId: "game123",
    teamId: "team123",
    player: { gameId: "game123", playerId: "player123" },
    logger: { warn: vi.fn() },
  }

  const publishExecute = vi.fn().mockResolvedValue(undefined)
  let result: Awaited<ReturnType<TeamLeaveService["execute"]>>
  let error: unknown

  beforeEach(() => {
    vi.restoreAllMocks()
    publishExecute.mockClear()
  })

  describe("when the player leaves their current team", () => {
    beforeEach(async () => {
      vi.mocked(executeGameScript).mockResolvedValue([
        "Alice",
        "",
        "0",
      ] as Array<string | number>)

      result = await new TeamLeaveService(
        { eval: vi.fn(), hget: vi.fn().mockResolvedValue(null) },
        {
          execute: publishExecute,
        }
      ).execute({
        ...TEST_FIXTURES,
        logger: TEST_FIXTURES.logger,
      })
    })

    it("returns the new team membership and publishes the mutation", () => {
      expect(result).toEqual({
        playerId: TEST_FIXTURES.player.playerId,
        name: "Alice",
        teamId: null,
        ready: false,
      })
      expect(executeGameScript).toHaveBeenCalledWith(
        expect.anything(),
        teamLeaveScript,
        [
          redisKeys.game(TEST_FIXTURES.gameId),
          redisKeys.team(TEST_FIXTURES.gameId, TEST_FIXTURES.teamId),
          redisKeys.teamPlayers(TEST_FIXTURES.gameId, TEST_FIXTURES.teamId),
          redisKeys.gamePlayer(
            TEST_FIXTURES.gameId,
            TEST_FIXTURES.player.playerId
          ),
          redisKeys.teams(TEST_FIXTURES.gameId),
          redisKeys.teamNames(TEST_FIXTURES.gameId),
          redisKeys.teamColors(TEST_FIXTURES.gameId),
        ],
        [TEST_FIXTURES.player.playerId, TEST_FIXTURES.teamId, ""]
      )
      expect(publishExecute).toHaveBeenCalledOnce()
    })
  })

  describe("when the player already has no team", () => {
    beforeEach(async () => {
      vi.mocked(executeGameScript).mockResolvedValue([
        GAME_SCRIPT_RESULT.NO_OP,
        "Alice",
        "team456",
        "1",
      ])

      result = await new TeamLeaveService(
        { eval: vi.fn(), hget: vi.fn().mockResolvedValue(null) },
        {
          execute: publishExecute,
        }
      ).execute({
        ...TEST_FIXTURES,
        logger: TEST_FIXTURES.logger,
      })
    })

    it("parses the no-op result and retains the current team", () => {
      expect(result).toMatchObject({ teamId: "team456", ready: true })
      expect(publishExecute).toHaveBeenCalledOnce()
    })
  })

  describe("when the script result omits the current team", () => {
    beforeEach(async () => {
      vi.mocked(executeGameScript).mockResolvedValue(["Alice", 5, "0"])

      error = await new TeamLeaveService(
        { eval: vi.fn(), hget: vi.fn().mockResolvedValue(null) },
        {
          execute: publishExecute,
        }
      )
        .execute({
          ...TEST_FIXTURES,
          logger: TEST_FIXTURES.logger,
        })
        .catch((caught) => caught)
    })

    it("rejects the malformed result", () => {
      expect(error).toMatchObject({
        message: "Player mutation script returned an invalid player state",
      })
    })
  })
})
