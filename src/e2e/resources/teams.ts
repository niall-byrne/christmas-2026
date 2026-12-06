import { expect, type APIRequestContext } from "@playwright/test"
import type { GameReadResponse } from "@/contracts/game/api/data/game"
import { TEST_FIXTURES } from "@/e2e/resources/fixtures"
import { gameRead } from "@/e2e/resources/games"

export async function teamCreate(context: APIRequestContext, gameId: string) {
  const snapshot = (await gameRead(context, gameId)) as GameReadResponse
  const temporaryCreator = await ensureTeamCreator(context, gameId, snapshot)

  try {
    const response = await context.post(`/api/v1/games/${gameId}/teams`, {
      data: {
        name: nextTeamName(snapshot),
        color: nextTeamColor(snapshot),
      },
    })
    expect(response.status()).toBe(201)
    return (await response.json()) as { teamId: string }
  } finally {
    if (temporaryCreator) {
      await releaseTemporaryCreator(context, gameId)
    }
  }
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
) {
  const identityResponse = await context.get(
    `/api/v1/games/${gameId}/players/me`
  )
  if (identityResponse.status() === 200) {
    return false
  }
  expect(identityResponse.status()).toBe(401)

  const playerName = findUnclaimedPlayerName(snapshot)
  expect(playerName, "team creation needs an available recipient").toBeTruthy()
  const claimResponse = await context.post(`/api/v1/games/${gameId}/players`, {
    data: { name: playerName },
  })
  expect(claimResponse.status()).toBe(201)
  return true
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

async function releaseTemporaryCreator(
  context: APIRequestContext,
  gameId: string
) {
  const removalResponse = await context.delete(
    `/api/v1/games/${gameId}/players`
  )
  expect(removalResponse.status()).toBe(200)
}
