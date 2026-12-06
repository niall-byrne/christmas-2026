import { beforeEach, describe, expect, it, vi } from "vitest"
import { executeGameScript } from "@/game/api/redis/scripts/execute"
import { PlayerRemovalCancelService } from "@/game/api/services/playerRemovalCancel"

vi.mock("@/game/api/redis/scripts/execute", () => ({
  executeGameScript: vi.fn(),
}))

describe("PlayerRemovalCancelService", () => {
  const TEST_FIXTURES = {
    gameId: "game123",
    targetPlayerId: "target123",
    caller: { gameId: "game123", playerId: "caller123" },
  }

  const exists = vi.fn()
  let result: Awaited<ReturnType<PlayerRemovalCancelService["execute"]>>

  beforeEach(() => {
    vi.restoreAllMocks()
    exists.mockReset()
    exists.mockResolvedValue(0)
    vi.mocked(executeGameScript).mockResolvedValue(["1"])
  })

  describe("when cancellation removes the pending vote", () => {
    beforeEach(async () => {
      result = await new PlayerRemovalCancelService({
        eval: vi.fn(),
        exists,
      }).execute(TEST_FIXTURES)
    })

    it("reports that the vote is no longer pending", () => {
      expect(result).toEqual({
        targetPlayerId: TEST_FIXTURES.targetPlayerId,
        pending: false,
      })
      expect(executeGameScript).toHaveBeenCalledOnce()
      expect(exists).toHaveBeenCalledOnce()
    })
  })

  describe("when another approval keeps the vote active", () => {
    beforeEach(async () => {
      exists.mockResolvedValue(1)
      result = await new PlayerRemovalCancelService({
        eval: vi.fn(),
        exists,
      }).execute(TEST_FIXTURES)
    })

    it("reports the remaining pending vote", () => {
      expect(result.pending).toBe(true)
    })
  })
})
