import { expect } from "@playwright/test"
import type { PlaywrightTestHost } from "@/e2e/resources/api"
import { gameApiPaths } from "@/e2e/resources/gameApiPaths"
import { createLevelOneScenario } from "@/e2e/resources/levelOneTestHelpers"
import { createTestRedisClient } from "@/e2e/resources/redis"
import { redisKeys } from "@/game/api/redis/redisKeys"
import { gameRead } from "@/e2e/resources/games"
import { LEVEL_TWO_TUNING } from "@/contracts/game/api/data/levelTwo"

const TEST_FIXTURES = {
  levelOneRoundStartedAt: "2020-01-01T00:00:00.000Z",
  levelOneRoundEndsAt: "2020-01-01T00:02:00.000Z",
} as const

type LevelOneScenario = Awaited<ReturnType<typeof createLevelOneScenario>>

export type LevelTwoScenario = LevelOneScenario & {
  redis: ReturnType<typeof createTestRedisClient>
  dispose: () => Promise<void>
}

export async function createLevelTwoScenario(
  playwright: PlaywrightTestHost
): Promise<LevelTwoScenario> {
  const scenario = await createLevelOneScenario(playwright)
  const redis = createTestRedisClient()

  await redis.hset(
    redisKeys.levelOne(scenario.gameId),
    "roundStartedAt",
    TEST_FIXTURES.levelOneRoundStartedAt,
    "roundEndsAt",
    TEST_FIXTURES.levelOneRoundEndsAt,
    "roundStatus",
    "level_complete",
    "completedAt",
    TEST_FIXTURES.levelOneRoundEndsAt
  )

  const aliceAdvance = await scenario.aliceSession.post(
    gameApiPaths.levelOneDone(scenario.gameId)
  )
  if (aliceAdvance.status() !== 200) {
    throw new Error(
      `Failed to record Alice's Level One recap Done: ${aliceAdvance.status()}`
    )
  }

  const bobAdvance = await scenario.bobSession.post(
    gameApiPaths.levelOneDone(scenario.gameId)
  )
  if (bobAdvance.status() !== 200) {
    throw new Error(
      `Failed to advance game ${scenario.gameId} to Level Two: ${bobAdvance.status()}`
    )
  }

  return {
    ...scenario,
    redis,
    async dispose() {
      await redis.quit()
      await scenario.dispose()
    },
  }
}

async function completeLevelTwoScenario(scenario: LevelTwoScenario) {
  const now = Date.now()
  await scenario.redis.hset(
    redisKeys.levelTwo(scenario.gameId),
    "roundStatus",
    "level_complete",
    "roundStartedAt",
    new Date(now - 120_000).toISOString(),
    "roundEndsAt",
    new Date(now).toISOString(),
    "completedAt",
    new Date(now).toISOString()
  )
  await gameRead(scenario.roomSession, scenario.gameId)

  const aliceResponse = await scenario.aliceSession.post(
    gameApiPaths.levelTwoDone(scenario.gameId)
  )
  expect(aliceResponse.status()).toBe(200)

  const bobResponse = await scenario.bobSession.post(
    gameApiPaths.levelTwoDone(scenario.gameId)
  )
  expect(bobResponse.status()).toBe(200)
  expect(await bobResponse.json()).toEqual({ currentLevel: 3 })

  const snapshot = await gameRead(scenario.roomSession, scenario.gameId)
  expect(snapshot.game.currentLevel).toBe(3)
  return snapshot
}

export async function createCompletedGameScenario(
  playwright: PlaywrightTestHost
) {
  const scenario = await createLevelTwoScenario(playwright)
  await startLevelTwoRound(scenario)
  const snapshot = await completeLevelTwoScenario(scenario)
  return { ...scenario, snapshot }
}

export async function assignLevelTwoRoles(scenario: LevelTwoScenario) {
  const planterResponse = await scenario.aliceSession.post(
    gameApiPaths.levelTwoRole(scenario.gameId),
    { data: { role: "planter" } }
  )
  const decoratorResponse = await scenario.bobSession.post(
    gameApiPaths.levelTwoRole(scenario.gameId),
    { data: { role: "decorator" } }
  )

  return { planterResponse, decoratorResponse }
}

export async function startLevelTwoRound(scenario: LevelTwoScenario) {
  const roleResponses = await assignLevelTwoRoles(scenario)
  const aliceReadyResponse = await scenario.aliceSession.post(
    gameApiPaths.levelTwoReady(scenario.gameId)
  )
  const bobReadyResponse = await scenario.bobSession.post(
    gameApiPaths.levelTwoReady(scenario.gameId)
  )

  const now = Date.now()
  await scenario.redis.hset(
    redisKeys.levelTwo(scenario.gameId),
    "roundStatus",
    "level_countdown",
    "roundStartedAt",
    new Date(now - LEVEL_TWO_TUNING.countdownDurationMs).toISOString(),
    "roundEndsAt",
    new Date(now).toISOString(),
    "completedAt",
    ""
  )
  await gameRead(scenario.roomSession, scenario.gameId)

  return { ...roleResponses, aliceReadyResponse, bobReadyResponse }
}
