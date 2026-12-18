import { describe, expect, it } from "vitest"
import { redisKeys } from "@/game/api/redis/redisKeys"

describe("redisKeys", () => {
  const gameId = "a1b2c3d4e5f6g7h8i9j0k1l2"
  const teamId = "z9y8x7w6v5u4t3s2r1q0p9o8"
  const playerId = "m1n2b3v4c5x6z7l8k9j0h1g2"

  it("builds top-level game keys accurately", () => {
    expect(redisKeys.game(gameId)).toBe(`game:${gameId}`)
    expect(redisKeys.cards(gameId)).toBe(`game:${gameId}:cards`)
    expect(redisKeys.teams(gameId)).toBe(`game:${gameId}:teams`)
    expect(redisKeys.teamNames(gameId)).toBe(`game:${gameId}:team_names`)
    expect(redisKeys.teamColors(gameId)).toBe(`game:${gameId}:team_colors`)
    expect(redisKeys.players(gameId)).toBe(`game:${gameId}:players`)
    expect(redisKeys.playerNames(gameId)).toBe(`game:${gameId}:player_names`)
    expect(redisKeys.messageRateLimit(gameId, playerId)).toBe(
      `game:${gameId}:msg-rl:${playerId}`
    )
    expect(redisKeys.gameExpirationKeys(gameId)).toEqual([
      redisKeys.game(gameId),
      redisKeys.cards(gameId),
      redisKeys.teams(gameId),
      redisKeys.teamNames(gameId),
      redisKeys.teamColors(gameId),
      redisKeys.players(gameId),
      redisKeys.playerNames(gameId),
      redisKeys.levelOne(gameId),
      redisKeys.levelOneReady(gameId),
      redisKeys.levelTwo(gameId),
      redisKeys.levelTwoReady(gameId),
    ])
  })

  it("builds Level One state keys accurately", () => {
    const levelKey = `game:${gameId}:level:1`

    expect(redisKeys.levelOne(gameId)).toBe(levelKey)
    expect(redisKeys.levelOneReady(gameId)).toBe(`${levelKey}:ready`)
    expect(redisKeys.levelOnePlayer(gameId, playerId)).toBe(
      `${levelKey}:player:${playerId}`
    )
    expect(redisKeys.levelOnePlayerActive(gameId, playerId)).toBe(
      `${levelKey}:player:${playerId}:active`
    )
    expect(redisKeys.levelOnePlayerQueue(gameId, playerId)).toBe(
      `${levelKey}:player:${playerId}:queue`
    )
    expect(redisKeys.levelOnePlayerAnswered(gameId, playerId)).toBe(
      `${levelKey}:player:${playerId}:answered`
    )
    expect(redisKeys.levelOnePlayerPermutation(gameId, playerId)).toBe(
      `${levelKey}:player:${playerId}:permutation`
    )
    expect(redisKeys.levelOneTeamPassed(gameId, teamId)).toBe(
      `${levelKey}:team:${teamId}:passed`
    )
  })

  it("builds Level Two state keys accurately", () => {
    const levelKey = `game:${gameId}:level:2`

    expect(redisKeys.levelTwo(gameId)).toBe(levelKey)
    expect(redisKeys.levelTwoReady(gameId)).toBe(`${levelKey}:ready`)
    expect(redisKeys.levelTwoTeam(gameId, teamId)).toBe(
      `${levelKey}:team:${teamId}`
    )
  })

  it("builds team and game-level player keys accurately", () => {
    expect(redisKeys.teamPrefix(gameId)).toBe(`game:${gameId}:team:`)
    expect(redisKeys.teamPlayersSuffix).toBe(":players")
    expect(redisKeys.team(gameId, teamId)).toBe(`game:${gameId}:team:${teamId}`)
    expect(redisKeys.teamPlayers(gameId, teamId)).toBe(
      `game:${gameId}:team:${teamId}:players`
    )
    expect(redisKeys.player(gameId, playerId)).toBe(
      `game:${gameId}:player:${playerId}`
    )
    expect(redisKeys.gamePlayer(gameId, playerId)).toBe(
      `game:${gameId}:player:${playerId}`
    )
    expect(redisKeys.removePlayerVote(gameId, playerId)).toBe(
      `game:${gameId}:remove-vote:${playerId}`
    )
    expect(redisKeys.removePlayerVoteApprovals(gameId, playerId)).toBe(
      `game:${gameId}:remove-vote:${playerId}:approvals`
    )
  })
})
