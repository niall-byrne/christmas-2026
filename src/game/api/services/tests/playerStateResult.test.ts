import { beforeEach, describe, expect, it } from "vitest"
import { GameScriptContractError } from "@/game/api/redis/scripts/errors/gameScriptContract"
import { GAME_SCRIPT_RESULT } from "@/game/api/redis/scripts/resultCodes"
import { PlayerStateResultService } from "@/game/api/services/playerStateResult"

describe("PlayerStateResultService", () => {
  const TEST_FIXTURES = {
    readyOffset: 2,
  }

  let result: Awaited<ReturnType<PlayerStateResultService["execute"]>>
  let error: unknown

  describe("when the script returns a player state", () => {
    beforeEach(async () => {
      result = await new PlayerStateResultService().execute({
        result: ["Alice", "team123", "1"],
        readyOffset: TEST_FIXTURES.readyOffset,
      })
    })

    it("returns the name, readiness, and result offset", () => {
      expect(result).toEqual({ offset: 0, name: "Alice", ready: true })
    })
  })

  describe("when the script returns a no-op player state", () => {
    beforeEach(async () => {
      result = await new PlayerStateResultService().execute({
        result: [GAME_SCRIPT_RESULT.NO_OP, "Alice", "team123", "0"],
        readyOffset: TEST_FIXTURES.readyOffset,
      })
    })

    it("accounts for the no-op result prefix", () => {
      expect(result).toEqual({ offset: 1, name: "Alice", ready: false })
    })
  })

  describe("when the script returns an invalid player state", () => {
    beforeEach(async () => {
      error = await new PlayerStateResultService()
        .execute({
          result: ["Alice", "team123", "ready"],
          readyOffset: TEST_FIXTURES.readyOffset,
        })
        .catch((caught) => caught)
    })

    it("throws a player-state contract error", () => {
      expect(error).toBeInstanceOf(GameScriptContractError)
    })
  })
})
