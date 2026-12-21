import { expect, test } from "@/e2e/resources/test"
import { createLevelOneScenario } from "@/e2e/resources/levelOneTestHelpers"
import { levelOneScriptAt } from "@/e2e/resources/levelOneScripts"
import { createTestRedisClient } from "@/e2e/resources/redis"
import { redisKeys } from "@/game/api/redis/redisKeys"

test.describe("Level One deadline boundaries", () => {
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

  for (const action of ["next", "pass", "answer"] as const) {
    test.describe(`when ${action} sees an already completed round after clock regression`, () => {
      let result: unknown
      let beforeRevision: string | null

      test.beforeEach(async () => {
        const levelKey = redisKeys.levelOne(scenario.gameId)
        await redis.hset(
          levelKey,
          "roundStartedAt",
          new Date(TEST_FIXTURES.now - 120_000).toISOString(),
          "roundEndsAt",
          new Date(TEST_FIXTURES.now).toISOString(),
          "roundStatus",
          "level_complete",
          "completedAt",
          new Date(TEST_FIXTURES.now).toISOString()
        )
        beforeRevision = await redis.hget(
          redisKeys.game(scenario.gameId),
          "revision"
        )
        const args =
          action === "next"
            ? [
                TEST_FIXTURES.lyric.id,
                TEST_FIXTURES.lyric.title,
                TEST_FIXTURES.lyric.prompt,
              ]
            : action === "answer"
              ? [
                  TEST_FIXTURES.lyric.spaced,
                  TEST_FIXTURES.lyric.compact,
                  TEST_FIXTURES.lyric.id,
                  TEST_FIXTURES.lyric.spaced,
                  TEST_FIXTURES.lyric.compact,
                ]
              : []
        result = await redis.eval(
          await levelOneScriptAt(action, TEST_FIXTURES.now - 1),
          5,
          redisKeys.game(scenario.gameId),
          redisKeys.gamePlayer(scenario.gameId, scenario.alicePlayerId),
          redisKeys.players(scenario.gameId),
          redisKeys.teams(scenario.gameId),
          levelKey,
          scenario.alicePlayerId,
          ...args
        )
      })

      test("keeps persisted completion authoritative without mutating", async () => {
        expect(result).toEqual(["ROUND_EXPIRED"])
        expect(
          await redis.hget(redisKeys.game(scenario.gameId), "revision")
        ).toBe(beforeRevision)
      })
    })

    for (const { label, deadlineOffset, expired } of [
      { label: "one millisecond before", deadlineOffset: 1, expired: false },
      { label: "exactly at", deadlineOffset: 0, expired: true },
      { label: "one millisecond after", deadlineOffset: -1, expired: true },
    ]) {
      test.describe(`when ${action} is processed ${label} the deadline`, () => {
        let result: unknown
        let beforeRevision: number
        let afterRevision: number
        let roundStatus: string | null
        let active: Record<string, string>
        let score: string | null

        test.beforeEach(async () => {
          const deadline = TEST_FIXTURES.now + deadlineOffset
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
          if (action === "next") {
            await redis.del(`${playerKey}:active`)
            await redis.del(`${playerKey}:permutation`)
            await redis.rpush(
              `${playerKey}:permutation`,
              TEST_FIXTURES.lyric.id
            )
          } else {
            await redis.hset(
              `${playerKey}:active`,
              "id",
              TEST_FIXTURES.lyric.id,
              "title",
              TEST_FIXTURES.lyric.title,
              "prompt",
              TEST_FIXTURES.lyric.prompt,
              "drawnAt",
              new Date(TEST_FIXTURES.now - 1000).toISOString(),
              "drawnAtMs",
              String(TEST_FIXTURES.now - 1000)
            )
          }
          const args =
            action === "next"
              ? [
                  TEST_FIXTURES.lyric.id,
                  TEST_FIXTURES.lyric.title,
                  TEST_FIXTURES.lyric.prompt,
                ]
              : action === "answer"
                ? [
                    TEST_FIXTURES.lyric.spaced,
                    TEST_FIXTURES.lyric.compact,
                    TEST_FIXTURES.lyric.id,
                    TEST_FIXTURES.lyric.spaced,
                    TEST_FIXTURES.lyric.compact,
                  ]
                : []
          const script = await levelOneScriptAt(action, TEST_FIXTURES.now)
          beforeRevision = Number(
            await redis.hget(redisKeys.game(scenario.gameId), "revision")
          )
          result = await redis.eval(
            script,
            5,
            redisKeys.game(scenario.gameId),
            redisKeys.gamePlayer(scenario.gameId, scenario.alicePlayerId),
            redisKeys.players(scenario.gameId),
            redisKeys.teams(scenario.gameId),
            levelKey,
            scenario.alicePlayerId,
            ...args
          )
          afterRevision = Number(
            await redis.hget(redisKeys.game(scenario.gameId), "revision")
          )
          roundStatus = await redis.hget(levelKey, "roundStatus")
          active = await redis.hgetall(`${playerKey}:active`)
          score = await redis.hget(
            redisKeys.team(scenario.gameId, scenario.teamId),
            "score"
          )
        })

        test("applies the deadline guard at the exact millisecond", () => {
          if (expired) {
            expect(result).toEqual(["OK", "ROUND_EXPIRED"])
            expect(roundStatus).toBe("level_complete")
          } else {
            expect(Array.isArray(result) && result[0]).toBe("OK")
            expect(roundStatus).toBe("level_in_progress")
          }
          expect(afterRevision).toBe(beforeRevision + 1)
        })

        test("does not apply the gameplay mutation after the deadline", () => {
          if (expired) {
            expect(score).toBe("0")
            expect(active.id).toBe(
              action === "next" ? undefined : TEST_FIXTURES.lyric.id
            )
          } else if (action === "answer") {
            expect(score).toBe("150")
            expect(active.id).toBeUndefined()
          } else {
            expect(active.id).toBe(
              action === "next" ? TEST_FIXTURES.lyric.id : undefined
            )
          }
        })
      })
    }
  }
})
