import type { APIRequestContext } from "@playwright/test"
import { expect, test } from "@/e2e/resources/test"
import { createApiContext, createPlayerApiContext } from "@/e2e/resources/api"
import { gameRead } from "@/e2e/resources/games"
import { gameApiPaths } from "@/e2e/resources/gameApiPaths"
import { createLevelOneScenario } from "@/e2e/resources/levelOneTestHelpers"
import {
  createTestRedisClient,
  subscribeToGameStateEvents,
} from "@/e2e/resources/redis"
import { redisKeys } from "@/game/api/redis/redisKeys"
import { ApiErrorCode } from "@/contracts/game/api/data"

const TEST_FIXTURES = {
  invalidAnswer: { answer: "answer" },
} as const

const actions = [
  {
    name: "ready",
    path: (gameId: string) => gameApiPaths.levelOneReady(gameId),
    data: undefined,
  },
  {
    name: "next",
    path: (gameId: string) => gameApiPaths.levelOneNext(gameId),
    data: undefined,
  },
  {
    name: "pass",
    path: (gameId: string) => gameApiPaths.levelOnePass(gameId),
    data: undefined,
  },
  {
    name: "answer",
    path: (gameId: string) => gameApiPaths.levelOneAnswer(gameId),
    data: TEST_FIXTURES.invalidAnswer,
  },
  {
    name: "done",
    path: (gameId: string) => gameApiPaths.levelOneDone(gameId),
    data: undefined,
  },
] as const

test.describe("Level One endpoint errors", () => {
  for (const action of actions) {
    test.describe(`POST /${action.name}`, () => {
      let scenario: Awaited<ReturnType<typeof createLevelOneScenario>>
      let beforeRevision: number
      let unauthenticated: APIRequestContext
      let noPlayerIdentity: APIRequestContext

      test.beforeEach(async ({ playwright }) => {
        scenario = await createLevelOneScenario(playwright)
        await scenario.startRound()
        beforeRevision = (await gameRead(scenario.roomSession, scenario.gameId))
          .game.revision
        unauthenticated = await createApiContext(playwright)
        noPlayerIdentity = await createPlayerApiContext(
          playwright,
          scenario.roomSession
        )
      })

      test.afterEach(async () => {
        await unauthenticated.dispose()
        await noPlayerIdentity.dispose()
        await scenario.dispose()
      })

      for (const { label, session } of [
        { label: "room credentials", session: () => unauthenticated },
        { label: "a player identity", session: () => noPlayerIdentity },
      ]) {
        test(`rejects requests without ${label} without mutation or publication`, async () => {
          const subscriber = await subscribeToGameStateEvents(scenario.gameId)
          const response = await session().post(action.path(scenario.gameId), {
            data: action.data,
          })
          const hasEvent = await subscriber.hasMessageAfterPing()
          await subscriber.close()

          expect(response.status()).toBe(401)
          await expect(response.json()).resolves.toMatchObject({
            error: ApiErrorCode.UNAUTHORIZED,
          })
          expect(
            (await gameRead(scenario.roomSession, scenario.gameId)).game
              .revision
          ).toBe(beforeRevision)
          expect(hasEvent).toBe(false)
        })
      }
    })
  }

  test.describe("POST /answer request validation", () => {
    let scenario: Awaited<ReturnType<typeof createLevelOneScenario>>

    test.beforeEach(async ({ playwright }) => {
      scenario = await createLevelOneScenario(playwright)
      await scenario.startRound()
    })

    test.afterEach(async () => scenario.dispose())

    for (const { label, request, error } of [
      {
        label: "missing body",
        request: undefined,
        error: ApiErrorCode.INVALID_JSON,
      },
      {
        label: "invalid body",
        request: { answer: "   " },
        error: ApiErrorCode.INVALID_REQUEST,
      },
    ]) {
      test(`rejects a ${label}`, async () => {
        const before = await gameRead(scenario.roomSession, scenario.gameId)
        const response = await scenario.aliceSession.post(
          gameApiPaths.levelOneAnswer(scenario.gameId),
          request === undefined ? undefined : { data: request }
        )
        expect(response.status()).toBe(400)
        await expect(response.json()).resolves.toMatchObject({ error })
        expect(
          (await gameRead(scenario.roomSession, scenario.gameId)).game.revision
        ).toBe(before.game.revision)
      })
    }
  })

  test.describe("when a player identity belongs to another game", () => {
    let target: Awaited<ReturnType<typeof createLevelOneScenario>>
    let other: Awaited<ReturnType<typeof createLevelOneScenario>>

    test.beforeEach(async ({ playwright }) => {
      target = await createLevelOneScenario(playwright)
      await target.startRound()
      other = await createLevelOneScenario(playwright)
    })

    test.afterEach(async () => {
      await target.dispose()
      await other.dispose()
    })

    for (const action of actions) {
      test(`rejects the ${action.name} action`, async () => {
        const response = await other.aliceSession.post(
          action.path(target.gameId),
          { data: action.data }
        )
        expect(response.status()).toBe(401)
        await expect(response.json()).resolves.toMatchObject({
          error: ApiErrorCode.UNAUTHORIZED,
        })
      })
    }
  })

  test.describe("mapped gameplay action errors", () => {
    let scenario: Awaited<ReturnType<typeof createLevelOneScenario>>

    test.beforeEach(async ({ playwright }) => {
      scenario = await createLevelOneScenario(playwright)
      await scenario.startRound()
    })

    test.afterEach(async () => scenario.dispose())

    test("maps next with an occupied slot without mutation or publication", async () => {
      await scenario.draw(scenario.aliceSession)
      const before = await gameRead(scenario.roomSession, scenario.gameId)
      const subscriber = await subscribeToGameStateEvents(scenario.gameId)
      const response = await scenario.aliceSession.post(
        gameApiPaths.levelOneNext(scenario.gameId)
      )
      const hasEvent = await subscriber.hasMessageAfterPing()
      await subscriber.close()

      expect(response.status()).toBe(200)
      await expect(response.json()).resolves.toMatchObject({
        activeLyric: { id: expect.any(String) },
      })
      expect(
        (await gameRead(scenario.roomSession, scenario.gameId)).game.revision
      ).toBe(before.game.revision)
      expect(hasEvent).toBe(false)
    })

    for (const { label, path, data, error } of [
      {
        label: "ready during an active round",
        path: (gameId: string) => gameApiPaths.levelOneReady(gameId),
        data: undefined,
        error: ApiErrorCode.ROUND_INACTIVE,
      },
      {
        label: "pass without an active lyric",
        path: (gameId: string) => gameApiPaths.levelOnePass(gameId),
        data: undefined,
        error: ApiErrorCode.NO_ACTIVE_ITEM,
      },
      {
        label: "answer without an active lyric",
        path: (gameId: string) => gameApiPaths.levelOneAnswer(gameId),
        data: TEST_FIXTURES.invalidAnswer,
        error: ApiErrorCode.NO_ACTIVE_ITEM,
      },
      {
        label: "done during an active round",
        path: (gameId: string) => gameApiPaths.levelOneDone(gameId),
        data: undefined,
        error: ApiErrorCode.ROUND_INACTIVE,
      },
    ]) {
      test(`maps ${label} without mutation or publication`, async () => {
        if (
          label === "pass without an active lyric" ||
          label === "answer without an active lyric"
        ) {
          const redis = createTestRedisClient()
          await redis.del(
            redisKeys.levelOnePlayerActive(
              scenario.gameId,
              scenario.alicePlayerId
            )
          )
          await redis.quit()
        }

        const before = await gameRead(scenario.roomSession, scenario.gameId)
        const subscriber = await subscribeToGameStateEvents(scenario.gameId)
        const response = await scenario.aliceSession.post(
          path(scenario.gameId),
          { data }
        )
        const hasEvent = await subscriber.hasMessageAfterPing()
        await subscriber.close()

        expect(response.status()).toBe(409)
        await expect(response.json()).resolves.toMatchObject({ error })
        expect(
          (await gameRead(scenario.roomSession, scenario.gameId)).game.revision
        ).toBe(before.game.revision)
        if (label !== "ready during an active round") {
          expect(hasEvent).toBe(false)
        }
      })
    }
  })
})
