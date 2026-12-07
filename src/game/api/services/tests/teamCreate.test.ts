import { beforeEach, describe, expect, it, vi } from "vitest"
import { executeGameScript } from "@/game/api/redis/scripts/execute"
import { teamCreateScript } from "@/game/api/redis/scripts/teamCreate"
import { redisKeys } from "@/game/api/redis/redisKeys"
import { gameIds } from "@/game/api/services/ids"
import { TeamCreateService } from "@/game/api/services/teamCreate"

vi.mock("@/game/api/redis/scripts/execute", () => ({
  executeGameScript: vi.fn(),
}))

describe("TeamCreateService", () => {
  const TEST_FIXTURES = {
    gameId: "game123",
    teamId: "team123",
    player: { gameId: "game123", playerId: "player123" },
    name: "Winter Team",
    color: "#AABBCC",
    logger: { warn: vi.fn() },
  }

  const publishExecute = vi.fn().mockResolvedValue(undefined)
  const redisHget = vi.fn().mockResolvedValue(null)
  let result: Awaited<ReturnType<TeamCreateService["execute"]>>
  let error: unknown

  beforeEach(() => {
    vi.restoreAllMocks()
    publishExecute.mockClear()
    redisHget.mockReset().mockResolvedValue(null)
    vi.spyOn(gameIds, "createEntityId").mockReturnValue(TEST_FIXTURES.teamId)
    vi.mocked(executeGameScript).mockResolvedValue([TEST_FIXTURES.teamId])
  })

  describe("when the team is created", () => {
    beforeEach(async () => {
      result = await new TeamCreateService(
        { eval: vi.fn(), hget: redisHget },
        {
          execute: publishExecute,
        }
      ).execute({
        gameId: TEST_FIXTURES.gameId,
        name: TEST_FIXTURES.name,
        color: TEST_FIXTURES.color,
        player: TEST_FIXTURES.player,
        logger: TEST_FIXTURES.logger,
      })
    })

    it("returns normalized team details and publishes the state", () => {
      expect(result).toEqual({
        teamId: TEST_FIXTURES.teamId,
        name: TEST_FIXTURES.name,
        color: "#aabbcc",
        score: 0,
      })
      expect(executeGameScript).toHaveBeenCalledWith(
        expect.anything(),
        teamCreateScript,
        [
          redisKeys.game(TEST_FIXTURES.gameId),
          redisKeys.teams(TEST_FIXTURES.gameId),
          redisKeys.teamNames(TEST_FIXTURES.gameId),
          redisKeys.teamColors(TEST_FIXTURES.gameId),
          redisKeys.team(TEST_FIXTURES.gameId, TEST_FIXTURES.teamId),
          redisKeys.players(TEST_FIXTURES.gameId),
          redisKeys.gamePlayer(
            TEST_FIXTURES.gameId,
            TEST_FIXTURES.player.playerId
          ),
          redisKeys.teamPlayers(TEST_FIXTURES.gameId, TEST_FIXTURES.teamId),
        ],
        [
          "winter team",
          "#aabbcc",
          TEST_FIXTURES.teamId,
          "Winter Team",
          "#aabbcc",
          "0",
          TEST_FIXTURES.player.playerId,
          "",
          "",
        ]
      )
      expect(publishExecute).toHaveBeenCalledOnce()
    })
  })

  describe("when the script returns another team identifier", () => {
    beforeEach(async () => {
      vi.mocked(executeGameScript).mockResolvedValue(["other-team"])
      error = await new TeamCreateService(
        { eval: vi.fn(), hget: redisHget },
        {
          execute: publishExecute,
        }
      )
        .execute({
          gameId: TEST_FIXTURES.gameId,
          name: TEST_FIXTURES.name,
          color: TEST_FIXTURES.color,
          player: TEST_FIXTURES.player,
          logger: TEST_FIXTURES.logger,
        })
        .catch((caught) => caught)
    })

    it("throws a script contract error", () => {
      expect(error).toMatchObject({
        message: "Create-team script returned an invalid team ID",
      })
    })
  })

  describe("when the caller's existing team has no stored normalized name", () => {
    beforeEach(async () => {
      redisHget.mockImplementation(async (key: string, field: string) => {
        if (key === "game:game123:player:player123" && field === "team_id") {
          return "legacy-team"
        }
        if (key === "game:game123:team:legacy-team" && field === "name") {
          return "NORTH\u00a0STAR"
        }
        return null
      })

      await new TeamCreateService(
        { eval: vi.fn(), hget: redisHget },
        { execute: publishExecute }
      ).execute({
        gameId: TEST_FIXTURES.gameId,
        name: TEST_FIXTURES.name,
        color: TEST_FIXTURES.color,
        player: TEST_FIXTURES.player,
        logger: TEST_FIXTURES.logger,
      })
    })

    it("passes the JavaScript-normalized old team name to the script", () => {
      expect(executeGameScript).toHaveBeenCalledWith(
        expect.anything(),
        teamCreateScript,
        [
          redisKeys.game(TEST_FIXTURES.gameId),
          redisKeys.teams(TEST_FIXTURES.gameId),
          redisKeys.teamNames(TEST_FIXTURES.gameId),
          redisKeys.teamColors(TEST_FIXTURES.gameId),
          redisKeys.team(TEST_FIXTURES.gameId, TEST_FIXTURES.teamId),
          redisKeys.players(TEST_FIXTURES.gameId),
          redisKeys.gamePlayer(
            TEST_FIXTURES.gameId,
            TEST_FIXTURES.player.playerId
          ),
          redisKeys.teamPlayers(TEST_FIXTURES.gameId, TEST_FIXTURES.teamId),
        ],
        [
          "winter team",
          "#aabbcc",
          TEST_FIXTURES.teamId,
          "Winter Team",
          "#aabbcc",
          "0",
          TEST_FIXTURES.player.playerId,
          "legacy-team",
          "north star",
        ]
      )
    })
  })
})
