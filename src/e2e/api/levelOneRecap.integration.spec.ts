import { expect, test } from "@/e2e/resources/test"
import { gameRead } from "@/e2e/resources/games"
import { gameApiPaths } from "@/e2e/resources/gameApiPaths"
import { createLevelOneScenario } from "@/e2e/resources/levelOneTestHelpers"
import { createTestRedisClient } from "@/e2e/resources/redis"
import { redisKeys } from "@/game/api/redis/redisKeys"
import { ApiErrorCode } from "@/contracts/game/api/data"

test.describe("Level One recap", () => {
  const TEST_FIXTURES = {
    roundStartedAt: "2020-01-01T00:00:00.000Z",
    roundEndsAt: "2020-01-01T00:02:00.000Z",
  } as const

  let redis: ReturnType<typeof createTestRedisClient>
  let scenario: Awaited<ReturnType<typeof createLevelOneScenario>>

  test.beforeEach(async ({ playwright }) => {
    scenario = await createLevelOneScenario(playwright)
    await scenario.startRound()
    redis = createTestRedisClient()
    await redis.hset(
      redisKeys.levelOne(scenario.gameId),
      "roundStartedAt",
      TEST_FIXTURES.roundStartedAt,
      "roundEndsAt",
      TEST_FIXTURES.roundEndsAt
    )
    await gameRead(scenario.roomSession, scenario.gameId)
  })

  test.afterEach(async () => {
    await redis.quit()
    await scenario.dispose()
  })

  test.describe("when completed phase timestamps are malformed", () => {
    let response: Awaited<ReturnType<typeof scenario.aliceSession.post>>
    let beforeRevision: string | null
    let beforeLevel: string | null

    test.beforeEach(async () => {
      await redis.hdel(
        redisKeys.levelOne(scenario.gameId),
        "roundStartedAt",
        "completedAt"
      )
      beforeRevision = await redis.hget(
        redisKeys.game(scenario.gameId),
        "revision"
      )
      beforeLevel = await redis.hget(redisKeys.game(scenario.gameId), "level")
      response = await scenario.aliceSession.post(
        gameApiPaths.levelOneDone(scenario.gameId)
      )
    })

    test("rejects without advancing or incrementing revision", async () => {
      expect(response.status()).toBe(500)
      await expect(response.json()).resolves.toMatchObject({
        error: ApiErrorCode.INVALID_GAME_STATE,
      })
      expect(
        await redis.hget(redisKeys.game(scenario.gameId), "revision")
      ).toBe(beforeRevision)
      expect(await redis.hget(redisKeys.game(scenario.gameId), "level")).toBe(
        beforeLevel
      )
    })
  })

  test.describe("when a player completes the recap", () => {
    let firstResponseStatus: number
    let secondResponseStatus: number
    let state: Awaited<ReturnType<typeof gameRead>>

    test.beforeEach(async () => {
      firstResponseStatus = (
        await scenario.aliceSession.post(
          gameApiPaths.levelOneDone(scenario.gameId)
        )
      ).status()
      secondResponseStatus = (
        await scenario.bobSession.post(
          gameApiPaths.levelOneDone(scenario.gameId)
        )
      ).status()
      state = await gameRead(scenario.roomSession, scenario.gameId)
    })

    test("advances to Level Two once and retains Level One state", () => {
      expect(firstResponseStatus).toBe(200)
      expect(secondResponseStatus).toBe(200)
      expect(state.game.currentLevel).toBe(2)
      expect(state.levels[1]!.roundStatus).toBe("level_complete")
    })
  })

  test.describe("when the parent game has a remaining TTL", () => {
    const TEST_TTL_MS = 300_000

    async function advanceToLevelTwo() {
      expect(
        await redis.pexpire(redisKeys.game(scenario.gameId), TEST_TTL_MS)
      ).toBe(1)
      const aliceResponse = await scenario.aliceSession.post(
        gameApiPaths.levelOneDone(scenario.gameId)
      )
      expect(aliceResponse.status()).toBe(200)
      const bobResponse = await scenario.bobSession.post(
        gameApiPaths.levelOneDone(scenario.gameId)
      )
      expect(bobResponse.status()).toBe(200)
    }

    test("propagates the TTL to the Level Two hash and team hash", async () => {
      await advanceToLevelTwo()

      const rootTtl = await redis.pttl(redisKeys.game(scenario.gameId))
      const levelTwoTtl = await redis.pttl(redisKeys.levelTwo(scenario.gameId))
      const teamTtl = await redis.pttl(
        redisKeys.levelTwoTeam(scenario.gameId, scenario.teamId)
      )

      expect(rootTtl).toBeGreaterThan(TEST_TTL_MS - 1_000)
      expect(levelTwoTtl).toBeGreaterThan(TEST_TTL_MS - 1_000)
      expect(teamTtl).toBeGreaterThan(TEST_TTL_MS - 1_000)
      expect(Math.abs(levelTwoTtl - rootTtl)).toBeLessThanOrEqual(50)
      expect(Math.abs(teamTtl - rootTtl)).toBeLessThanOrEqual(50)
    })

    test("retains the parent TTL when readiness creates the ready key", async () => {
      await advanceToLevelTwo()
      expect(
        (
          await scenario.aliceSession.post(
            gameApiPaths.levelTwoRole(scenario.gameId),
            { data: { role: "planter" } }
          )
        ).status()
      ).toBe(200)
      expect(
        (
          await scenario.bobSession.post(
            gameApiPaths.levelTwoRole(scenario.gameId),
            { data: { role: "decorator" } }
          )
        ).status()
      ).toBe(200)
      expect(
        (
          await scenario.aliceSession.post(
            gameApiPaths.levelTwoReady(scenario.gameId)
          )
        ).status()
      ).toBe(200)

      const rootTtl = await redis.pttl(redisKeys.game(scenario.gameId))
      const readyTtl = await redis.pttl(
        redisKeys.levelTwoReady(scenario.gameId)
      )

      expect(readyTtl).toBeGreaterThan(0)
      expect(Math.abs(readyTtl - rootTtl)).toBeLessThanOrEqual(50)
    })
  })
})
