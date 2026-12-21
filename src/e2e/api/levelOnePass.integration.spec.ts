import { expect, test } from "@/e2e/resources/test"
import { gameRead } from "@/e2e/resources/games"
import { gameApiPaths } from "@/e2e/resources/gameApiPaths"
import { createLevelOneScenario } from "@/e2e/resources/levelOneTestHelpers"
import {
  createTestRedisClient,
  subscribeToGameStateEvents,
} from "@/e2e/resources/redis"
import { redisKeys } from "@/game/api/redis/redisKeys"
import lyricCatalogue from "@/game/api/levelOne/level-1-christmas-carols-phrases.json" with { type: "json" }

test.describe("Level One passing", () => {
  const TEST_FIXTURES = {
    actionConflictError: "ACTION_CONFLICT",
  } as const

  let redis: ReturnType<typeof createTestRedisClient>
  let scenario: Awaited<ReturnType<typeof createLevelOneScenario>>
  let aliceLyric: { id: string }

  test.beforeEach(async ({ playwright }) => {
    scenario = await createLevelOneScenario(playwright)
    redis = createTestRedisClient()
    await scenario.startRound()
    aliceLyric = await scenario.draw(scenario.aliceSession)
  })

  test.afterEach(async () => {
    await redis.quit()
    await scenario.dispose()
  })

  test.describe("when the teammate does not hold the same lyric", () => {
    let responseStatus: number
    let state: Awaited<ReturnType<typeof gameRead>>

    test.beforeEach(async () => {
      const alternate = lyricCatalogue.lyrics.find(
        (lyric) => lyric.id !== aliceLyric.id
      )!
      await redis.hset(
        redisKeys.levelOnePlayerActive(scenario.gameId, scenario.bobPlayerId),
        "id",
        alternate.id,
        "title",
        alternate.carol,
        "prompt",
        alternate.prompt,
        "drawnAt",
        new Date().toISOString(),
        "drawnAtMs",
        String(Date.now())
      )

      responseStatus = (
        await scenario.aliceSession.post(
          gameApiPaths.levelOnePass(scenario.gameId)
        )
      ).status()
      state = await gameRead(scenario.roomSession, scenario.gameId)
    })

    test("queues the lyric and forfeits the team bonus", () => {
      expect(responseStatus).toBe(200)
      expect(state.levels[1]!.players[scenario.bobPlayerId]).toMatchObject({
        passedQueue: [aliceLyric.id],
      })
      expect(state.levels[1]!.passedLyricsByTeamId[scenario.teamId]).toEqual([
        aliceLyric.id,
      ])
      expect(state.levels[1]!.passedAnyByTeamId[scenario.teamId]).toBe(true)
      expect(
        state.levels[1]!.completionBonusAwardedByTeamId[scenario.teamId]
      ).toBe(false)
    })
  })

  test.describe("when the teammate already holds the same lyric", () => {
    let response: Awaited<ReturnType<typeof scenario.aliceSession.post>>

    test.beforeEach(async () => {
      const lyric = lyricCatalogue.lyrics.find(
        (entry) => entry.id === aliceLyric.id
      )!
      await redis.hset(
        redisKeys.levelOnePlayerActive(scenario.gameId, scenario.bobPlayerId),
        "id",
        lyric.id,
        "title",
        lyric.carol,
        "prompt",
        lyric.prompt,
        "drawnAt",
        new Date().toISOString(),
        "drawnAtMs",
        String(Date.now())
      )
      response = await scenario.aliceSession.post(
        gameApiPaths.levelOnePass(scenario.gameId)
      )
    })

    test("drops the duplicate without adding it to the queue", async () => {
      expect(response.status()).toBe(200)
      await expect(response.json()).resolves.toMatchObject({
        queuedForPlayerId: null,
        droppedDuplicate: true,
      })
    })
  })
  test.describe("when multiple lyrics are passed", () => {
    let secondLyric: { id: string }
    let state: Awaited<ReturnType<typeof gameRead>>
    let delivered: { id: string }

    test.beforeEach(async () => {
      await redis.del(
        redisKeys.levelOnePlayerActive(scenario.gameId, scenario.bobPlayerId)
      )
      expect(
        (
          await scenario.aliceSession.post(
            gameApiPaths.levelOnePass(scenario.gameId)
          )
        ).status()
      ).toBe(200)
      secondLyric = await scenario.draw(scenario.aliceSession)
      expect(
        (
          await scenario.aliceSession.post(
            gameApiPaths.levelOnePass(scenario.gameId)
          )
        ).status()
      ).toBe(200)
      delivered = await scenario.draw(scenario.bobSession)
      state = await gameRead(scenario.roomSession, scenario.gameId)
    })

    test("delivers passed lyrics in FIFO order", () => {
      expect(delivered.id).toBe(aliceLyric.id)
      expect(state.levels[1]!.players[scenario.bobPlayerId]).toMatchObject({
        passedQueue: [secondLyric.id],
        activeLyric: { id: aliceLyric.id },
      })
    })
  })

  test.describe("when the teammate already has the lyric queued", () => {
    let response: Awaited<ReturnType<typeof scenario.aliceSession.post>>
    let state: Awaited<ReturnType<typeof gameRead>>

    test.beforeEach(async () => {
      await redis.rpush(
        redisKeys.levelOnePlayerQueue(scenario.gameId, scenario.bobPlayerId),
        aliceLyric.id
      )
      response = await scenario.aliceSession.post(
        gameApiPaths.levelOnePass(scenario.gameId)
      )
      state = await gameRead(scenario.roomSession, scenario.gameId)
    })

    test("retains the existing queue entry without duplicating it", async () => {
      expect(response.status()).toBe(200)
      await expect(response.json()).resolves.toMatchObject({
        queuedForPlayerId: null,
        droppedDuplicate: false,
      })
      expect(
        state.levels[1]!.players[scenario.bobPlayerId]!.passedQueue
      ).toEqual([aliceLyric.id])
    })
  })

  test.describe("when the teammate already answered the lyric", () => {
    let response: Awaited<ReturnType<typeof scenario.aliceSession.post>>
    let state: Awaited<ReturnType<typeof gameRead>>

    test.beforeEach(async () => {
      await redis.sadd(
        redisKeys.levelOnePlayerAnswered(scenario.gameId, scenario.bobPlayerId),
        aliceLyric.id
      )
      response = await scenario.aliceSession.post(
        gameApiPaths.levelOnePass(scenario.gameId)
      )
      state = await gameRead(scenario.roomSession, scenario.gameId)
    })

    test("drops the redundant handoff", async () => {
      expect(response.status()).toBe(200)
      await expect(response.json()).resolves.toMatchObject({
        queuedForPlayerId: null,
        droppedDuplicate: true,
      })
      expect(
        state.levels[1]!.players[scenario.bobPlayerId]!.passedQueue
      ).toEqual([])
    })
  })

  test.describe("when the same lyric is passed twice", () => {
    let response: Awaited<ReturnType<typeof scenario.aliceSession.post>>

    test.beforeEach(async () => {
      await scenario.aliceSession.post(
        gameApiPaths.levelOnePass(scenario.gameId)
      )
      const lyric = lyricCatalogue.lyrics.find(
        (entry) => entry.id === aliceLyric.id
      )!
      await redis.hset(
        redisKeys.levelOnePlayerActive(scenario.gameId, scenario.alicePlayerId),
        "id",
        lyric.id,
        "title",
        lyric.carol,
        "prompt",
        lyric.prompt,
        "drawnAt",
        new Date().toISOString(),
        "drawnAtMs",
        String(Date.now())
      )
      response = await scenario.aliceSession.post(
        gameApiPaths.levelOnePass(scenario.gameId)
      )
    })

    test("rejects re-passing", async () => {
      expect(response.status()).toBe(409)
      await expect(response.json()).resolves.toMatchObject({
        error: TEST_FIXTURES.actionConflictError,
      })
    })
  })

  test.describe("when a client reconnects after a pass", () => {
    let state: Awaited<ReturnType<typeof gameRead>>

    test.beforeEach(async () => {
      await scenario.aliceSession.post(
        gameApiPaths.levelOnePass(scenario.gameId)
      )
      state = await gameRead(scenario.roomSession, scenario.gameId)
    })

    test("recovers the passed queue from the snapshot", () => {
      expect(
        state.levels[1]!.players[scenario.bobPlayerId]!.passedQueue
      ).toEqual([aliceLyric.id])
    })
  })

  test.describe("when pass and answer race on the same active lyric", () => {
    let statuses: number[]
    let state: Awaited<ReturnType<typeof gameRead>>
    let beforeRevision: number
    let event: unknown

    test.beforeEach(async () => {
      const lyric = lyricCatalogue.lyrics.find(
        (entry) => entry.id === aliceLyric.id
      )!
      const subscriber = await subscribeToGameStateEvents(scenario.gameId)
      beforeRevision = (await gameRead(scenario.roomSession, scenario.gameId))
        .game.revision
      const [pass, answer] = await Promise.all([
        scenario.aliceSession.post(gameApiPaths.levelOnePass(scenario.gameId)),
        scenario.aliceSession.post(
          gameApiPaths.levelOneAnswer(scenario.gameId),
          {
            data: { answer: lyric.answers[0] },
          }
        ),
      ])
      statuses = [pass.status(), answer.status()]
      event = await subscriber.nextMessage()
      await subscriber.close()
      state = await gameRead(scenario.roomSession, scenario.gameId)
    })

    test("serializes exactly one mutation and publishes it", () => {
      expect(statuses.sort()).toEqual([200, 409])
      expect(state.game.revision).toBe(beforeRevision + 1)
      expect(
        state.levels[1]!.players[scenario.alicePlayerId]!.activeLyric
      ).toBeNull()
      expect(event).toMatchObject({
        type: "game.state.changed",
        data: { game: { revision: beforeRevision + 1 } },
      })
    })
  })

  test.describe("when the passer later needs the lyric", () => {
    let answerStatus: number
    let state: Awaited<ReturnType<typeof gameRead>>

    test.beforeEach(async () => {
      await redis.del(
        redisKeys.levelOnePlayerPermutation(
          scenario.gameId,
          scenario.alicePlayerId
        )
      )
      const pass = await scenario.aliceSession.post(
        gameApiPaths.levelOnePass(scenario.gameId)
      )
      expect(pass.status()).toBe(200)
      const redrawn = await scenario.draw(scenario.aliceSession)
      expect(redrawn.id).toBe(aliceLyric.id)
      const lyric = lyricCatalogue.lyrics.find(
        (entry) => entry.id === aliceLyric.id
      )!
      answerStatus = (
        await scenario.aliceSession.post(
          gameApiPaths.levelOneAnswer(scenario.gameId),
          { data: { answer: lyric.answers[0] } }
        )
      ).status()
      state = await gameRead(scenario.roomSession, scenario.gameId)
    })

    test("can answer the passed lyric independently", () => {
      expect(answerStatus).toBe(200)
      expect(
        state.levels[1]!.players[scenario.alicePlayerId]!.answeredLyricIds
      ).toContain(aliceLyric.id)
    })
  })
})
