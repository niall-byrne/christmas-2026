import { expect, test } from "@/e2e/resources/test"
import { gameRead } from "@/e2e/resources/games"
import { gameApiPaths } from "@/e2e/resources/gameApiPaths"
import { createLevelOneScenario } from "@/e2e/resources/levelOneTestHelpers"
import {
  createTestRedisClient,
  subscribeToGameStateEvents,
  waitForGameStateSubscribers,
} from "@/e2e/resources/redis"
import { redisKeys } from "@/game/api/redis/redisKeys"
import { ApiErrorCode } from "@/contracts/game/api/data"

test.describe("Level One expiry", () => {
  const TEST_FIXTURES = {
    roundStartedAt: "2020-01-01T00:00:00.000Z",
    roundEndsAt: "2020-01-01T00:02:00.000Z",
  } as const

  let redis: ReturnType<typeof createTestRedisClient>
  let scenario: Awaited<ReturnType<typeof createLevelOneScenario>>

  test.beforeEach(async ({ playwright }) => {
    scenario = await createLevelOneScenario(playwright)
    await scenario.startRound()
    await scenario.draw(scenario.aliceSession)
    redis = createTestRedisClient()
    await redis.hset(
      redisKeys.levelOne(scenario.gameId),
      "roundStartedAt",
      TEST_FIXTURES.roundStartedAt,
      "roundEndsAt",
      TEST_FIXTURES.roundEndsAt
    )
  })

  test.afterEach(async () => {
    await redis.quit()
    await scenario.dispose()
  })

  test.describe("when a gameplay request arrives after the deadline", () => {
    let response: Awaited<ReturnType<typeof scenario.aliceSession.post>>
    let event: unknown

    test.beforeEach(async () => {
      const subscriber = await subscribeToGameStateEvents(scenario.gameId)
      await waitForGameStateSubscribers(scenario.gameId)
      response = await scenario.aliceSession.post(
        gameApiPaths.levelOneNext(scenario.gameId)
      )
      event = await subscriber.nextMessage()
      await subscriber.close()
    })

    test("commits, publishes, and returns ROUND_EXPIRED", async () => {
      expect(response.status()).toBe(410)
      expect(await response.json()).toMatchObject({
        error: ApiErrorCode.ROUND_EXPIRED,
      })
      expect(event).toMatchObject({
        type: "game.state.changed",
        data: {
          levels: {
            1: {
              roundStatus: "level_complete",
              completedAt: expect.any(String),
            },
          },
        },
      })
    })
  })

  test.describe("when a disconnected player reconnects by snapshot", () => {
    let state: Awaited<ReturnType<typeof gameRead>>
    let revision: number
    let event: unknown
    let hasExtraEvent: boolean

    test.beforeEach(async () => {
      const subscriber = await subscribeToGameStateEvents(scenario.gameId)
      state = await gameRead(scenario.roomSession, scenario.gameId)
      event = await subscriber.nextMessage()
      await gameRead(scenario.roomSession, scenario.gameId)
      hasExtraEvent = await subscriber.hasMessageAfterPing()
      await subscriber.close()
      const redis = createTestRedisClient()
      revision = Number(
        await redis.hget(redisKeys.game(scenario.gameId), "revision")
      )
      await redis.quit()
    })

    test("atomically closes the expired round", () => {
      expect(state.levels[1]).toMatchObject({
        roundStatus: "level_complete",
        completedAt: expect.any(String),
      })
    })

    test("returns the revision committed by the expiry transition", () => {
      expect(state.game.revision).toBe(revision)
    })

    test("broadcasts the ended snapshot to connected players", () => {
      expect(event).toEqual({ type: "game.state.changed", data: state })
    })

    test("does not broadcast again on a subsequent snapshot read", () => {
      expect(hasExtraEvent).toBe(false)
    })
  })

  test.describe("when snapshot reads race to record expiry", () => {
    let states: Awaited<ReturnType<typeof gameRead>>[]
    let event: unknown
    let hasExtraEvent: boolean

    test.beforeEach(async () => {
      const subscriber = await subscribeToGameStateEvents(scenario.gameId)
      states = await Promise.all([
        gameRead(scenario.roomSession, scenario.gameId),
        gameRead(scenario.roomSession, scenario.gameId),
      ])
      event = await subscriber.nextMessage()
      hasExtraEvent = await subscriber.hasMessageAfterPing()
      await subscriber.close()
    })

    test("broadcasts one completed snapshot", () => {
      expect(states[0].levels[1]?.roundStatus).toBe("level_complete")
      expect(states[1].levels[1]?.roundStatus).toBe("level_complete")
      expect(event).toEqual({ type: "game.state.changed", data: states[0] })
      expect(hasExtraEvent).toBe(false)
    })
  })

  for (const { label, path } of [
    { label: "drawing a lyric", path: "next" },
    { label: "passing a lyric", path: "pass" },
    { label: "answering a lyric", path: "answer" },
  ]) {
    test.describe(`when ${label} after the deadline`, () => {
      let response: Awaited<ReturnType<typeof scenario.aliceSession.post>>
      let repeatedResponse: Awaited<
        ReturnType<typeof scenario.aliceSession.post>
      >
      let beforeRevision: number
      let afterRevision: number
      let repeatedRevision: number
      let beforeScore: string | null
      let afterScore: string | null
      let beforeActive: Record<string, string>
      let afterActive: Record<string, string>

      test.beforeEach(async () => {
        const redis = createTestRedisClient()
        beforeRevision = Number(
          await redis.hget(redisKeys.game(scenario.gameId), "revision")
        )
        beforeScore = await redis.hget(
          redisKeys.team(scenario.gameId, scenario.teamId),
          "score"
        )
        beforeActive = await redis.hgetall(
          redisKeys.levelOnePlayerActive(
            scenario.gameId,
            scenario.alicePlayerId
          )
        )
        response = await scenario.aliceSession.post(
          `${gameApiPaths.levelOne(scenario.gameId)}/${path}`,
          path === "answer" ? { data: { answer: "a valid answer" } } : undefined
        )
        afterRevision = Number(
          await redis.hget(redisKeys.game(scenario.gameId), "revision")
        )
        afterScore = await redis.hget(
          redisKeys.team(scenario.gameId, scenario.teamId),
          "score"
        )
        afterActive = await redis.hgetall(
          redisKeys.levelOnePlayerActive(
            scenario.gameId,
            scenario.alicePlayerId
          )
        )
        repeatedResponse = await scenario.aliceSession.post(
          `${gameApiPaths.levelOne(scenario.gameId)}/${path}`,
          path === "answer" ? { data: { answer: "a valid answer" } } : undefined
        )
        repeatedRevision = Number(
          await redis.hget(redisKeys.game(scenario.gameId), "revision")
        )
        await redis.quit()
      })
      test("rejects the gameplay action as expired", async () => {
        expect(response.status()).toBe(410)
        expect(await response.json()).toMatchObject({
          error: ApiErrorCode.ROUND_EXPIRED,
        })
      })
      test("records the expiry once without awarding points", () => {
        expect(afterRevision).toBe(beforeRevision + 1)
        expect(afterScore).toBe(beforeScore)
      })

      test("preserves the active lyric for recap", () => {
        expect(beforeActive.id).toBeTruthy()
        expect(afterActive).toEqual(beforeActive)
      })

      test("continues reporting expiry without another mutation", async () => {
        expect(repeatedResponse.status()).toBe(410)
        expect(await repeatedResponse.json()).toMatchObject({
          error: ApiErrorCode.ROUND_EXPIRED,
        })
        expect(repeatedRevision).toBe(afterRevision)
      })
    })
  }

  test.describe("when concurrent gameplay requests reach an expired round", () => {
    let statuses: number[]
    let beforeRevision: number
    let afterRevision: number

    test.beforeEach(async () => {
      const redis = createTestRedisClient()
      beforeRevision = Number(
        await redis.hget(redisKeys.game(scenario.gameId), "revision")
      )
      const responses = await Promise.all([
        scenario.aliceSession.post(gameApiPaths.levelOneNext(scenario.gameId)),
        scenario.bobSession.post(gameApiPaths.levelOneNext(scenario.gameId)),
      ])
      statuses = responses.map((response) => response.status()).sort()
      afterRevision = Number(
        await redis.hget(redisKeys.game(scenario.gameId), "revision")
      )
      await redis.quit()
    })

    test("allows only one expiry transition", () => {
      expect(statuses).toEqual([410, 410])
      expect(afterRevision).toBe(beforeRevision + 1)
    })
  })

  for (const { label, deadline } of [
    { label: "missing", deadline: "" },
    { label: "malformed", deadline: "not-a-date" },
    { label: "invalid calendar date", deadline: "2026-02-30T00:00:00.000Z" },
  ]) {
    for (const path of ["next", "pass", "answer"]) {
      test.describe(`when ${path} is called with a ${label} active deadline`, () => {
        let response: Awaited<ReturnType<typeof scenario.aliceSession.post>>
        let beforeRevision: string | null
        let afterRevision: string | null
        let roundStatus: string | null

        test.beforeEach(async () => {
          const redis = createTestRedisClient()
          await redis.hset(
            redisKeys.levelOne(scenario.gameId),
            "roundEndsAt",
            deadline
          )
          beforeRevision = await redis.hget(
            redisKeys.game(scenario.gameId),
            "revision"
          )
          response = await scenario.aliceSession.post(
            `${gameApiPaths.levelOne(scenario.gameId)}/${path}`,
            path === "answer"
              ? { data: { answer: "a valid answer" } }
              : undefined
          )
          afterRevision = await redis.hget(
            redisKeys.game(scenario.gameId),
            "revision"
          )
          roundStatus = await redis.hget(
            redisKeys.levelOne(scenario.gameId),
            "roundStatus"
          )
          await redis.quit()
        })

        test("rejects the invalid state without recording expiry", async () => {
          expect(response.status()).toBe(500)
          expect(await response.json()).toMatchObject({
            error: ApiErrorCode.INVALID_GAME_STATE,
          })
          expect(afterRevision).toBe(beforeRevision)
          expect(roundStatus).toBe("level_in_progress")
        })
      })
    }
  }
})
