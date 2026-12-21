// @vitest-environment node

import { describe, expect, it } from "vitest"
import { computeLevelThreeStandings } from "@/game/api/levelThree"

const TEST_FIXTURES = {
  teams: [
    { teamId: "team-b", name: "Blue", color: "#0000ff", score: 50 },
    { teamId: "team-a", name: "Red", color: "#ff0000", score: 50 },
    { teamId: "team-c", name: "Green", color: "#00ff00", score: 20 },
  ],
} as const

describe("computeLevelThreeStandings", () => {
  it("ranks teams by descending score and shares rank one on ties", () => {
    expect(computeLevelThreeStandings([...TEST_FIXTURES.teams])).toEqual({
      teamStandings: [
        {
          teamId: "team-a",
          name: "Red",
          color: "#ff0000",
          score: 50,
          rank: 1,
          isWinner: true,
        },
        {
          teamId: "team-b",
          name: "Blue",
          color: "#0000ff",
          score: 50,
          rank: 1,
          isWinner: true,
        },
        {
          teamId: "team-c",
          name: "Green",
          color: "#00ff00",
          score: 20,
          rank: 3,
          isWinner: false,
        },
      ],
      bonusCardWinner: { teamIds: ["team-a", "team-b"] },
    })
  })

  it("returns a unique winner for a unique top score", () => {
    const result = computeLevelThreeStandings([
      { teamId: "team-a", name: "Red", color: "#ff0000", score: 30 },
      { teamId: "team-b", name: "Blue", color: "#0000ff", score: 10 },
    ])

    expect(result.teamStandings[0]).toMatchObject({
      teamId: "team-a",
      rank: 1,
      isWinner: true,
    })
    expect(result.bonusCardWinner).toEqual({ teamIds: ["team-a"] })
  })

  it("returns an empty projection when no teams exist", () => {
    expect(computeLevelThreeStandings([])).toEqual({
      teamStandings: [],
      bonusCardWinner: { teamIds: [] },
    })
  })
})
