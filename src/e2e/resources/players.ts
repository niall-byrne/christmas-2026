import { expect, type APIRequestContext } from "@playwright/test"
import { TEST_FIXTURES } from "@/e2e/resources/fixtures"

export async function playerClaim(
  context: APIRequestContext,
  gameId: string,
  name = TEST_FIXTURES.player.name
) {
  const response = await context.post(`/api/v1/games/${gameId}/players`, {
    data: { name },
  })
  expect(response.status()).toBe(201)
  return response.json() as Promise<{ playerId: string }>
}

export async function playerAdd(
  context: APIRequestContext,
  gameId: string,
  teamId: string,
  name = TEST_FIXTURES.player.name
) {
  const player = await playerClaim(context, gameId, name)
  const assignment = await context.post(
    `/api/v1/games/${gameId}/teams/${teamId}/players`
  )
  expect(assignment.status()).toBe(200)
  return player
}
