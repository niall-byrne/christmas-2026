import { beforeEach, describe, expect, it, vi } from "vitest"
import { teamNormalizedName } from "@/game/api/redis/lookups/teams"

describe("teamNormalizedName", () => {
  const TEST_FIXTURES = {
    teamKey: "game:game123:team:team123",
    storedName: "north star",
    legacyName: "NORTH\u00a0STAR",
  }

  const hget = vi.fn()

  beforeEach(() => {
    hget.mockReset().mockResolvedValue(null)
  })

  it("uses the stored normalized team name when available", async () => {
    hget.mockImplementation(async (_key: string, field: string) =>
      field === "normalized_name" ? TEST_FIXTURES.storedName : "North Star"
    )

    await expect(
      teamNormalizedName({ hget }, TEST_FIXTURES.teamKey)
    ).resolves.toBe(TEST_FIXTURES.storedName)
  })

  it("normalizes the team name for a legacy team record", async () => {
    hget.mockImplementation(async (_key: string, field: string) =>
      field === "name" ? TEST_FIXTURES.legacyName : null
    )

    await expect(
      teamNormalizedName({ hget }, TEST_FIXTURES.teamKey)
    ).resolves.toBe("north star")
  })
})
