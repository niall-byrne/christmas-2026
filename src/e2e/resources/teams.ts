import { expect, type APIRequestContext } from "@playwright/test"
import type { GameReadResponse } from "@/contracts/game/api/data/game"
import { TEST_FIXTURES } from "@/e2e/resources/fixtures"
import { gameRead } from "@/e2e/resources/games"
import { createTestRedisClient } from "@/e2e/resources/redis"
import { redisKeys } from "@/game/api/redis/redisKeys"

export async function teamCreate(context: APIRequestContext, gameId: string) {
  const snapshot = (await gameRead(context, gameId)) as GameReadResponse
  const temporaryCreatorId = await ensureTeamCreator(context, gameId, snapshot)
  return createTeam(context, gameId, snapshot, temporaryCreatorId)
}

async function createTeam(
  context: APIRequestContext,
  gameId: string,
  snapshot: GameReadResponse,
  temporaryCreatorId: string | undefined
) {
  const response = await context.post(`/api/v1/games/${gameId}/teams`, {
    data: {
      name: nextTeamName(snapshot),
      color: nextTeamColor(snapshot),
    },
  })
  const team: { teamId: string } | undefined =
    response.status() === 201
      ? ((await response.json()) as { teamId: string })
      : undefined
  if (temporaryCreatorId) {
    await removeTemporaryCreatorFromFixture(
      gameId,
      team?.teamId,
      temporaryCreatorId
    )
  }
  expect(response.status()).toBe(201)
  if (!team) {
    throw new Error("Team creation returned no team")
  }
  return team
}

function findUnclaimedPlayerName(snapshot: GameReadResponse) {
  const claimedNames = new Set([
    ...snapshot.teams.flatMap((team) =>
      team.players.map((player) => player.name.toLowerCase())
    ),
    ...snapshot.unassignedPlayers.map((player) => player.name.toLowerCase()),
  ])
  return snapshot.recipients.find(
    (name) => !claimedNames.has(name.toLowerCase())
  )
}

async function ensureTeamCreator(
  context: APIRequestContext,
  gameId: string,
  snapshot: GameReadResponse
): Promise<string | undefined> {
  const identityResponse = await context.get(
    `/api/v1/games/${gameId}/players/me`
  )
  if (identityResponse.status() === 200) {
    return undefined
  }
  expect(identityResponse.status()).toBe(401)

  const playerName = findUnclaimedPlayerName(snapshot)
  expect(playerName, "team creation needs an available recipient").toBeTruthy()
  const claimResponse = await context.post(`/api/v1/games/${gameId}/players`, {
    data: { name: playerName },
  })
  expect(claimResponse.status()).toBe(201)
  return ((await claimResponse.json()) as { playerId: string }).playerId
}

function nextTeamName(snapshot: GameReadResponse) {
  const teamNames = new Set(
    snapshot.teams.map((team: { name: string }) => team.name.toLowerCase())
  )
  let teamName = TEST_FIXTURES.team.name
  let suffix = 2
  while (teamNames.has(teamName.toLowerCase())) {
    teamName = `${TEST_FIXTURES.team.name} ${suffix}`
    suffix += 1
  }
  return teamName
}

function nextTeamColor(snapshot: GameReadResponse) {
  const teamColors = new Set(
    snapshot.teams.map((team: { color: string }) => team.color.toLowerCase())
  )
  const color = TEST_FIXTURES.teamColors.find(
    (candidate) => !teamColors.has(candidate.toLowerCase())
  )
  expect(color, "team creation needs an available color").toBeTruthy()
  return color
}

async function removeTemporaryCreatorFromFixture(
  gameId: string,
  teamId: string | undefined,
  playerId: string
) {
  const redis = createTestRedisClient()
  try {
    const playerKey = redisKeys.gamePlayer(gameId, playerId)
    const normalizedName = await redis.hget(playerKey, "normalized_name")
    expect(normalizedName).toBeTruthy()
    await removeTemporaryCreatorFromRedis(
      redis,
      gameId,
      teamId,
      playerKey,
      playerId,
      normalizedName!
    )
  } finally {
    await redis.quit()
  }
}

async function removeTemporaryCreatorFromRedis(
  redis: ReturnType<typeof createTestRedisClient>,
  gameId: string,
  teamId: string | undefined,
  playerKey: string,
  playerId: string,
  normalizedName: string
) {
  const keys = [
    teamId ? redisKeys.teamPlayers(gameId, teamId) : "",
    redisKeys.players(gameId),
    redisKeys.playerNames(gameId),
    playerKey,
  ]
  const result = await redis.eval(
    `
      if KEYS[1] ~= "" then
        redis.call("SREM", KEYS[1], ARGV[1])
      end
      redis.call("SREM", KEYS[2], ARGV[1])
      redis.call("SREM", KEYS[3], ARGV[2])
      redis.call("DEL", KEYS[4])
      return 1
    `,
    4,
    ...keys,
    playerId,
    normalizedName
  )
  expect(result).toBe(1)
}
