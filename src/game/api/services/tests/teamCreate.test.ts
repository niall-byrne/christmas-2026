import { beforeEach, describe, expect, it, vi } from "vitest"
import { executeGameScript } from "@/game/api/redis/scripts/execute"
import { gameIds } from "@/game/api/services/ids"
import { TeamCreateService } from "@/game/api/services/teamCreate"

vi.mock("@/game/api/redis/scripts/execute", () => ({
  executeGameScript: vi.fn(),
}))

describe("TeamCreateService", () => {
  const TEST_FIXTURES = {
    gameId: "game123",
    teamId: "team123",
    name: "Winter Team",
    color: "#AABBCC",
    logger: { warn: vi.fn() },
  }

  const publishExecute = vi.fn().mockResolvedValue(undefined)
  let result: Awaited<ReturnType<TeamCreateService["execute"]>>
  let error: unknown

  beforeEach(() => {
    vi.restoreAllMocks()
    publishExecute.mockClear()
    vi.spyOn(gameIds, "createEntityId").mockReturnValue(TEST_FIXTURES.teamId)
    vi.mocked(executeGameScript).mockResolvedValue([TEST_FIXTURES.teamId])
  })

  describe("when the team is created", () => {
    beforeEach(async () => {
      result = await new TeamCreateService(
        { eval: vi.fn() },
        {
          execute: publishExecute,
        }
      ).execute({
        gameId: TEST_FIXTURES.gameId,
        name: TEST_FIXTURES.name,
        color: TEST_FIXTURES.color,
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
        expect.any(String),
        expect.any(Array),
        [
          "winter team",
          "#aabbcc",
          TEST_FIXTURES.teamId,
          "Winter Team",
          "#aabbcc",
          "0",
        ]
      )
      expect(publishExecute).toHaveBeenCalledOnce()
    })
  })

  describe("when the script returns another team identifier", () => {
    beforeEach(async () => {
      vi.mocked(executeGameScript).mockResolvedValue(["other-team"])
      error = await new TeamCreateService(
        { eval: vi.fn() },
        {
          execute: publishExecute,
        }
      )
        .execute({
          gameId: TEST_FIXTURES.gameId,
          name: TEST_FIXTURES.name,
          color: TEST_FIXTURES.color,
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
})
