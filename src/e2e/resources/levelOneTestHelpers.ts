import type { APIRequestContext } from "@playwright/test"
import { expect } from "@playwright/test"
import {
  createPlayerApiContext,
  type PlaywrightTestHost,
} from "@/e2e/resources/api"
import { gameApiPaths } from "@/e2e/resources/gameApiPaths"
import { gameRead, gameSessionCreate } from "@/e2e/resources/games"
import { playerClaim } from "@/e2e/resources/players"
import { teamCreate } from "@/e2e/resources/teams"
import { createTestRedisClient } from "@/e2e/resources/redis"
import { redisKeys } from "@/game/api/redis/redisKeys"

export async function createLevelOneScenario(playwright: PlaywrightTestHost) {
  const fixture = await gameSessionCreate(playwright)
  const gameId = fixture.gameId
  const roomSession = fixture.session
  const aliceSession = await createPlayerApiContext(playwright, roomSession)
  const bobSession = await createPlayerApiContext(playwright, roomSession)
  const alicePlayerId = (await playerClaim(aliceSession, gameId, "Alice"))
    .playerId
  const bobPlayerId = (await playerClaim(bobSession, gameId, "Bob")).playerId
  const teamId = (await teamCreate(aliceSession, gameId)).teamId

  expect(
    (await aliceSession.post(gameApiPaths.teamPlayers(gameId, teamId))).status()
  ).toBe(200)
  expect(
    (await bobSession.post(gameApiPaths.teamPlayers(gameId, teamId))).status()
  ).toBe(200)
  expect((await aliceSession.post(gameApiPaths.ready(gameId))).status()).toBe(
    200
  )
  expect((await bobSession.post(gameApiPaths.ready(gameId))).status()).toBe(200)

  const before = await gameRead(roomSession, gameId)
  const start = await aliceSession.patch(`/api/v1/games/${gameId}`, {
    data: { level: 1, expectedRevision: before.game.revision },
  })
  expect(start.status()).toBe(200)

  return {
    gameId,
    roomSession,
    aliceSession,
    bobSession,
    alicePlayerId,
    bobPlayerId,
    teamId,
    async startRound() {
      expect(
        (await aliceSession.post(gameApiPaths.levelOneReady(gameId))).status()
      ).toBe(200)
      expect(
        (await bobSession.post(gameApiPaths.levelOneReady(gameId))).status()
      ).toBe(200)

      const redis = createTestRedisClient()
      const now = Date.now()
      const countdownStartedAt = new Date(now - 16_000).toISOString()
      const countdownEndsAt = new Date(now - 1_000).toISOString()
      await redis.hset(
        redisKeys.levelOne(gameId),
        "roundStartedAt",
        countdownStartedAt,
        "roundEndsAt",
        countdownEndsAt
      )
      await gameRead(roomSession, gameId)
      await redis.quit()
    },
    async draw(session: APIRequestContext) {
      const response = await session.post(gameApiPaths.levelOneNext(gameId))
      expect(response.status()).toBe(200)
      return (await response.json()).activeLyric as { id: string }
    },
    async dispose() {
      await Promise.all([
        roomSession.dispose(),
        aliceSession.dispose(),
        bobSession.dispose(),
      ])
    },
  }
}
