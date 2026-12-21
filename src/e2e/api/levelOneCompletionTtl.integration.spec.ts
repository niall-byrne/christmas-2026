import { expect, test } from "@/e2e/resources/test"
import {
  assignLevelTwoRoles,
  createLevelTwoScenario,
} from "@/e2e/resources/levelTwoTestHelpers"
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

  let scenario: Awaited<ReturnType<typeof createLevelTwoScenario>>

  test.beforeEach(async ({ playwright }) => {
    scenario = await createLevelTwoScenario(playwright)
    await assignLevelTwoRoles(scenario)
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

    await scenario.redis.sadd(
      redisKeys.levelOneReady(scenario.gameId),
      scenario.alicePlayerId,
      scenario.bobPlayerId
    )
    await scenario.redis.hset(
      redisKeys.levelOnePlayerActive(scenario.gameId, scenario.alicePlayerId),
      "id",
      TEST_FIXTURES.answeredLyricId,
      "title",
      "Test carol",
      "prompt",
      "Test ___",
      "drawnAt",
      new Date(now).toISOString(),
      "drawnAtMs",
      String(now)
    )
    await scenario.redis.rpush(
      redisKeys.levelOnePlayerPermutation(
        scenario.gameId,
        scenario.alicePlayerId
      ),
      TEST_FIXTURES.passedLyricId
    )
    await scenario.redis.rpush(
      redisKeys.levelOnePlayerQueue(scenario.gameId, scenario.alicePlayerId),
      TEST_FIXTURES.queuedLyricId
    )
    await scenario.redis.sadd(
      redisKeys.levelOnePlayerAnswered(scenario.gameId, scenario.alicePlayerId),
      TEST_FIXTURES.answeredLyricId
    )
    await scenario.redis.sadd(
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
    const rootTtl = await scenario.redis.ttl(redisKeys.game(scenario.gameId))
    const ttls = await Promise.all(keys.map((key) => scenario.redis.ttl(key)))

    expect(rootTtl).toBeGreaterThanOrEqual(GAME_COMPLETE_TTL_SECONDS - 60)
    for (const [index, ttl] of ttls.entries()) {
      expect(ttl, keys[index]).toBe(rootTtl)
    }
  })
})
