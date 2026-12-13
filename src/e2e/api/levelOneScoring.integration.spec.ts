import { expect, test } from "@/e2e/resources/test"
import { createLevelOneScenario } from "@/e2e/resources/levelOneTestHelpers"
import { levelOneScriptAt } from "@/e2e/resources/levelOneScripts"
import { createTestRedisClient } from "@/e2e/resources/redis"
import { redisKeys } from "@/game/api/redis/redisKeys"
import lyricCatalogue from "@/game/api/levelOne/level-1-christmas-carols-phrases.json" with { type: "json" }

test.describe("Level One speed scoring", () => {
  const TEST_FIXTURES = {
    now: Date.parse("2026-12-12T19:02:00.000Z"),
    lyric: {
      id: "carol_01",
      title: "Test carol",
      prompt: "Test ___",
      spaced: "test answer",
      compact: "testanswer",
    },
  }
  let scenario: Awaited<ReturnType<typeof createLevelOneScenario>>
  let redis: ReturnType<typeof createTestRedisClient>

  test.beforeEach(async ({ playwright }) => {
    scenario = await createLevelOneScenario(playwright)
    await scenario.startRound()
    redis = createTestRedisClient()
  })

  test.afterEach(async () => {
    await redis.quit()
    await scenario.dispose()
  })

  for (const { label, elapsedMs, award, tier } of [
    {
      label: "a negative elapsed time",
      elapsedMs: -1,
      award: "150",
      tier: "gold",
    },
    { label: "4999 ms", elapsedMs: 4999, award: "150", tier: "gold" },
    { label: "5000 ms", elapsedMs: 5000, award: "125", tier: "teal" },
    { label: "9999 ms", elapsedMs: 9999, award: "125", tier: "teal" },
    { label: "10000 ms", elapsedMs: 10000, award: "105", tier: "lime" },
    { label: "14999 ms", elapsedMs: 14999, award: "105", tier: "lime" },
    { label: "15000 ms", elapsedMs: 15000, award: "100", tier: "neutral" },
    { label: "19999 ms", elapsedMs: 19999, award: "100", tier: "neutral" },
    { label: "20000 ms", elapsedMs: 20000, award: "95", tier: "amber" },
    { label: "24999 ms", elapsedMs: 24999, award: "95", tier: "amber" },
    { label: "25000 ms", elapsedMs: 25000, award: "90", tier: "orange" },
    { label: "29999 ms", elapsedMs: 29999, award: "90", tier: "orange" },
    { label: "30000 ms", elapsedMs: 30000, award: "75", tier: "coral" },
  ]) {
    test.describe(`when an answer is processed after ${label}`, () => {
      let result: unknown
      let score: string | null

      test.beforeEach(async () => {
        const deadline = TEST_FIXTURES.now + 1000
        const levelKey = redisKeys.levelOne(scenario.gameId)
        const playerKey = redisKeys.levelOnePlayer(
          scenario.gameId,
          scenario.alicePlayerId
        )
        await redis.hset(
          levelKey,
          "roundStartedAt",
          new Date(deadline - 120_000).toISOString(),
          "roundEndsAt",
          new Date(deadline).toISOString()
        )
        await redis.hset(
          `${playerKey}:active`,
          "id",
          TEST_FIXTURES.lyric.id,
          "title",
          TEST_FIXTURES.lyric.title,
          "prompt",
          TEST_FIXTURES.lyric.prompt,
          "drawnAt",
          new Date(TEST_FIXTURES.now - elapsedMs).toISOString(),
          "drawnAtMs",
          String(TEST_FIXTURES.now - elapsedMs)
        )
        const script = await levelOneScriptAt("answer", TEST_FIXTURES.now)
        result = await redis.eval(
          script,
          5,
          redisKeys.game(scenario.gameId),
          redisKeys.gamePlayer(scenario.gameId, scenario.alicePlayerId),
          redisKeys.players(scenario.gameId),
          redisKeys.teams(scenario.gameId),
          levelKey,
          scenario.alicePlayerId,
          TEST_FIXTURES.lyric.spaced,
          TEST_FIXTURES.lyric.compact,
          TEST_FIXTURES.lyric.id,
          TEST_FIXTURES.lyric.spaced,
          TEST_FIXTURES.lyric.compact
        )
        score = await redis.hget(
          redisKeys.team(scenario.gameId, scenario.teamId),
          "score"
        )
      })

      test("awards the applicable speed tier", () => {
        expect(result).toEqual(["OK", "1", award, award, tier])
        expect(score).toBe(award)
      })
    })
  }
  test.describe("when the final answer completes every player across two teams", () => {
    let result: unknown
    let alphaScore: string | null
    let betaScore: string | null

    test.beforeEach(async () => {
      const now = TEST_FIXTURES.now
      const levelKey = redisKeys.levelOne(scenario.gameId)
      const betaTeamId = "b9c8d7e6f5g4h3i2j1k0l9m8"
      const carolPlayerId = "c1d2e3f4g5h6i7j8k9l0m1n2"
      const doraPlayerId = "d1e2f3g4h5i6j7k8l9m0n1o2"
      const allIds = lyricCatalogue.lyrics.map((lyric) => lyric.id)
      await redis.sadd(redisKeys.teams(scenario.gameId), betaTeamId)
      await redis.sadd(
        redisKeys.players(scenario.gameId),
        carolPlayerId,
        doraPlayerId
      )
      await redis.hset(
        redisKeys.team(scenario.gameId, betaTeamId),
        "name",
        "Beta",
        "color",
        "#334455",
        "score",
        "0"
      )
      await redis.sadd(
        redisKeys.teamPlayers(scenario.gameId, betaTeamId),
        carolPlayerId,
        doraPlayerId
      )
      for (const playerId of [carolPlayerId, doraPlayerId]) {
        await redis.hset(
          redisKeys.gamePlayer(scenario.gameId, playerId),
          "name",
          playerId,
          "team_id",
          betaTeamId,
          "ready",
          "1"
        )
      }
      await redis.hset(
        levelKey,
        "roundStartedAt",
        new Date(now - 119_000).toISOString(),
        "roundEndsAt",
        new Date(now + 1_000).toISOString(),
        "passedAny:" + betaTeamId,
        "false",
        "completionBonus:" + betaTeamId,
        "false",
        "passedAny:" + scenario.teamId,
        "false",
        "completionBonus:" + scenario.teamId,
        "false"
      )
      for (const playerId of [
        scenario.bobPlayerId,
        carolPlayerId,
        doraPlayerId,
      ]) {
        await redis.sadd(
          redisKeys.levelOnePlayerAnswered(scenario.gameId, playerId),
          ...allIds
        )
      }
      await redis.sadd(
        redisKeys.levelOnePlayerAnswered(
          scenario.gameId,
          scenario.alicePlayerId
        ),
        ...allIds.filter((id) => id !== TEST_FIXTURES.lyric.id)
      )
      await redis.hset(
        redisKeys.levelOnePlayerActive(scenario.gameId, scenario.alicePlayerId),
        "id",
        TEST_FIXTURES.lyric.id,
        "title",
        TEST_FIXTURES.lyric.title,
        "prompt",
        TEST_FIXTURES.lyric.prompt,
        "drawnAt",
        new Date(now).toISOString(),
        "drawnAtMs",
        String(now)
      )
      const acceptedArgs = allIds.flatMap((id) => [
        id,
        id === TEST_FIXTURES.lyric.id ? TEST_FIXTURES.lyric.spaced : id,
        id === TEST_FIXTURES.lyric.id ? TEST_FIXTURES.lyric.compact : id,
      ])
      result = await redis.eval(
        await levelOneScriptAt("answer", now),
        5,
        redisKeys.game(scenario.gameId),
        redisKeys.gamePlayer(scenario.gameId, scenario.alicePlayerId),
        redisKeys.players(scenario.gameId),
        redisKeys.teams(scenario.gameId),
        levelKey,
        scenario.alicePlayerId,
        TEST_FIXTURES.lyric.spaced,
        TEST_FIXTURES.lyric.compact,
        ...acceptedArgs
      )
      alphaScore = await redis.hget(
        redisKeys.team(scenario.gameId, scenario.teamId),
        "score"
      )
      betaScore = await redis.hget(
        redisKeys.team(scenario.gameId, betaTeamId),
        "score"
      )
    })

    test("awards one bonus to every eligible team only after global completion", () => {
      expect(result).toEqual(["OK", "1", "650", "650", "gold"])
      expect(alphaScore).toBe("650")
      expect(betaScore).toBe("500")
    })
  })
})
