import { expect, test } from "@/e2e/resources/test"
import { createLevelOneScenario } from "@/e2e/resources/levelOneTestHelpers"
import { createTestRedisClient } from "@/e2e/resources/redis"
import { redisKeys } from "@/game/api/redis/redisKeys"
import {
  GAME_COMPLETE_LEVEL,
  GAME_COMPLETE_TTL_SECONDS,
} from "@/contracts/game/api/data/game"

test.describe("Level One completion retention", () => {
  const TEST_FIXTURES = {
    queuedLyricId: "carol_01",
    answeredLyricId: "carol_02",
    passedLyricId: "carol_03",
  } as const

  let scenario: Awaited<ReturnType<typeof createLevelOneScenario>>
  let redis: ReturnType<typeof createTestRedisClient>

  test.beforeEach(async ({ playwright }) => {
    scenario = await createLevelOneScenario(playwright)
    await scenario.startRound()
    await scenario.draw(scenario.aliceSession)
    redis = createTestRedisClient()
    await redis.sadd(
      redisKeys.levelOneReady(scenario.gameId),
      scenario.alicePlayerId,
      scenario.bobPlayerId
    )
    await redis.rpush(
      redisKeys.levelOnePlayerQueue(scenario.gameId, scenario.alicePlayerId),
      TEST_FIXTURES.queuedLyricId
    )
    await redis.sadd(
      redisKeys.levelOnePlayerAnswered(scenario.gameId, scenario.alicePlayerId),
      TEST_FIXTURES.answeredLyricId
    )
    await redis.sadd(
      redisKeys.levelOneTeamPassed(scenario.gameId, scenario.teamId),
      TEST_FIXTURES.passedLyricId
    )
    const response = await scenario.roomSession.patch(
      `/api/v1/games/${scenario.gameId}`,
      { data: { level: GAME_COMPLETE_LEVEL } }
    )
    expect(response.status()).toBe(200)
  })

  test.afterEach(async () => {
    await redis.quit()
    await scenario.dispose()
  })

  test("applies the game retention TTL to every persisted Level One key", async () => {
    const keys = [
      redisKeys.levelOne(scenario.gameId),
      redisKeys.levelOneReady(scenario.gameId),
      redisKeys.levelOneTeamPassed(scenario.gameId, scenario.teamId),
      redisKeys.levelOnePlayerActive(scenario.gameId, scenario.alicePlayerId),
      redisKeys.levelOnePlayerQueue(scenario.gameId, scenario.alicePlayerId),
      redisKeys.levelOnePlayerAnswered(scenario.gameId, scenario.alicePlayerId),
      redisKeys.levelOnePlayerPermutation(
        scenario.gameId,
        scenario.alicePlayerId
      ),
    ]
    const rootTtl = await redis.ttl(redisKeys.game(scenario.gameId))
    const ttls = await Promise.all(keys.map((key) => redis.ttl(key)))

    expect(rootTtl).toBeGreaterThanOrEqual(GAME_COMPLETE_TTL_SECONDS - 60)
    for (const ttl of ttls) {
      expect(ttl).toBe(rootTtl)
    }
  })
})
