import { describe, expect, it } from "vitest"
import {
  LEVEL_ONE_FEEDBACK_DURATION_MS,
  LEVEL_ONE_URGENT_SECONDS,
  levelOneSpeedTier,
} from "@/game/ui/strings/levelOne"

describe("levelOneSpeedTier", () => {
  const TEST_FIXTURES = {
    tiers: [
      { elapsed: 0, points: 150 },
      { elapsed: 5, points: 125 },
      { elapsed: 10, points: 105 },
      { elapsed: 15, points: 100 },
      { elapsed: 20, points: 95 },
      { elapsed: 25, points: 90 },
      { elapsed: 30, points: 75 },
    ],
  } as const

  it("uses the configured presentation constants", () => {
    expect(LEVEL_ONE_URGENT_SECONDS).toBe(30)
    expect(LEVEL_ONE_FEEDBACK_DURATION_MS).toBe(2_000)
  })

  for (const fixture of TEST_FIXTURES.tiers) {
    it(`returns ${fixture.points} points at ${fixture.elapsed} seconds`, () => {
      expect(levelOneSpeedTier(fixture.elapsed).points).toBe(fixture.points)
    })
  }

  it("clamps negative elapsed time to the fastest tier", () => {
    expect(levelOneSpeedTier(-1).points).toBe(150)
  })
})
