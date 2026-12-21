import { expect, test } from "@/e2e/resources/test"
import { createLevelOneScenario } from "@/e2e/resources/levelOneTestHelpers"
import { levelOneScriptAt } from "@/e2e/resources/levelOneScripts"
import { createTestRedisClient } from "@/e2e/resources/redis"
import { redisKeys } from "@/game/api/redis/redisKeys"

function answerArguments(
  scenario: Awaited<ReturnType<typeof createLevelOneScenario>>
) {
  return [
    scenario.alicePlayerId,
    "test answer",
    "testanswer",
    "carol_01",
    "test answer",
    "testanswer",
  ]
}

test.describe("Level One malformed Redis state", () => {
  const TEST_FIXTURES = {
    now: Date.parse("2026-12-12T19:02:00.000Z"),
  } as const
  const now = TEST_FIXTURES.now
  let scenario: Awaited<ReturnType<typeof createLevelOneScenario>>
  let redis: ReturnType<typeof createTestRedisClient>

  test.beforeEach(async ({ playwright }) => {
    scenario = await createLevelOneScenario(playwright)
    await scenario.startRound()
    redis = createTestRedisClient()
    await redis.hset(
      redisKeys.levelOne(scenario.gameId),
      "roundStartedAt",
      new Date(now - 120_000).toISOString(),
      "roundEndsAt",
      new Date(now).toISOString()
    )
  })

  test.afterEach(async () => {
    await redis.quit()
    await scenario.dispose()
  })

  test.describe("when a correct answer sees a malformed team score", () => {
    let result: unknown
    let beforeRevision: string | null
    let beforeActive: Record<string, string>
    let beforeAnswered: string[]

    test.beforeEach(async () => {
      const activeKey = redisKeys.levelOnePlayerActive(
        scenario.gameId,
        scenario.alicePlayerId
      )
      await redis.hset(
        activeKey,
        "id",
        "carol_01",
        "title",
        "Test carol",
        "prompt",
        "Test ___",
        "drawnAt",
        new Date(now).toISOString(),
        "drawnAtMs",
        String(now)
      )
      await redis.hset(
        redisKeys.team(scenario.gameId, scenario.teamId),
        "score",
        "not-an-integer"
      )
      beforeRevision = await redis.hget(
        redisKeys.game(scenario.gameId),
        "revision"
      )
      beforeActive = await redis.hgetall(activeKey)
      beforeAnswered = await redis.smembers(
        redisKeys.levelOnePlayerAnswered(
          scenario.gameId,
          scenario.alicePlayerId
        )
      )
      result = await redis.eval(
        await levelOneScriptAt("answer", now - 1),
        5,
        redisKeys.game(scenario.gameId),
        redisKeys.gamePlayer(scenario.gameId, scenario.alicePlayerId),
        redisKeys.players(scenario.gameId),
        redisKeys.teams(scenario.gameId),
        redisKeys.levelOne(scenario.gameId),
        ...answerArguments(scenario)
      )
    })

    test("rejects without mutating score, answers, active state, or revision", async () => {
      expect(result).toEqual(["INVALID_GAME_STATE"])
      expect(
        await redis.hget(redisKeys.game(scenario.gameId), "revision")
      ).toBe(beforeRevision)
      expect(
        await redis.hget(
          redisKeys.team(scenario.gameId, scenario.teamId),
          "score"
        )
      ).toBe("not-an-integer")
      expect(
        await redis.hgetall(
          redisKeys.levelOnePlayerActive(
            scenario.gameId,
            scenario.alicePlayerId
          )
        )
      ).toEqual(beforeActive)
      expect(
        await redis.smembers(
          redisKeys.levelOnePlayerAnswered(
            scenario.gameId,
            scenario.alicePlayerId
          )
        )
      ).toEqual(beforeAnswered)
    })
  })

  for (const { action } of [
    { action: "next" as const },
    { action: "pass" as const },
  ]) {
    test.describe(`when ${action} sees an incomplete active lyric`, () => {
      let result: unknown
      let beforeRevision: string | null
      let beforeActive: Record<string, string>

      test.beforeEach(async () => {
        const activeKey = redisKeys.levelOnePlayerActive(
          scenario.gameId,
          scenario.alicePlayerId
        )
        await redis.del(activeKey)
        await redis.hset(activeKey, "id", "carol_01")
        beforeRevision = await redis.hget(
          redisKeys.game(scenario.gameId),
          "revision"
        )
        beforeActive = await redis.hgetall(activeKey)
        const args =
          action === "next" ? ["carol_01", "Test carol", "Test ___"] : []
        result = await redis.eval(
          await levelOneScriptAt(action, now - 1),
          5,
          redisKeys.game(scenario.gameId),
          redisKeys.gamePlayer(scenario.gameId, scenario.alicePlayerId),
          redisKeys.players(scenario.gameId),
          redisKeys.teams(scenario.gameId),
          redisKeys.levelOne(scenario.gameId),
          scenario.alicePlayerId,
          ...args
        )
      })

      test("rejects without consuming or publishing a state change", async () => {
        expect(result).toEqual(["INVALID_GAME_STATE"])
        expect(
          await redis.hget(redisKeys.game(scenario.gameId), "revision")
        ).toBe(beforeRevision)
        expect(
          await redis.hgetall(
            redisKeys.levelOnePlayerActive(
              scenario.gameId,
              scenario.alicePlayerId
            )
          )
        ).toEqual(beforeActive)
      })
    })
  }

  test.describe("when pass sees a wrong-type teammate queue", () => {
    let result: unknown
    let beforeRevision: string | null
    let beforeActive: Record<string, string>

    test.beforeEach(async () => {
      await redis.hset(
        redisKeys.levelOnePlayerActive(scenario.gameId, scenario.alicePlayerId),
        "id",
        "carol_01",
        "title",
        "Test carol",
        "prompt",
        "Test ___",
        "drawnAt",
        new Date(now).toISOString(),
        "drawnAtMs",
        String(now)
      )
      const teammateQueue = redisKeys.levelOnePlayerQueue(
        scenario.gameId,
        scenario.bobPlayerId
      )
      await redis.del(teammateQueue)
      await redis.set(teammateQueue, "wrong-type")
      beforeRevision = await redis.hget(
        redisKeys.game(scenario.gameId),
        "revision"
      )
      beforeActive = await redis.hgetall(
        redisKeys.levelOnePlayerActive(scenario.gameId, scenario.alicePlayerId)
      )
      result = await redis.eval(
        await levelOneScriptAt("pass", now - 1),
        5,
        redisKeys.game(scenario.gameId),
        redisKeys.gamePlayer(scenario.gameId, scenario.alicePlayerId),
        redisKeys.players(scenario.gameId),
        redisKeys.teams(scenario.gameId),
        redisKeys.levelOne(scenario.gameId),
        scenario.alicePlayerId
      )
    })

    test("rejects without clearing the active lyric or recording a pass", async () => {
      expect(result).toEqual(["INVALID_GAME_STATE"])
      expect(
        await redis.hget(redisKeys.game(scenario.gameId), "revision")
      ).toBe(beforeRevision)
      expect(
        await redis.hgetall(
          redisKeys.levelOnePlayerActive(
            scenario.gameId,
            scenario.alicePlayerId
          )
        )
      ).toEqual(beforeActive)
      expect(
        await redis.smembers(
          redisKeys.levelOneTeamPassed(scenario.gameId, scenario.teamId)
        )
      ).toEqual([])
      expect(
        await redis.hget(
          redisKeys.levelOne(scenario.gameId),
          `passedAny:${scenario.teamId}`
        )
      ).toBe("false")
    })
  })
})
