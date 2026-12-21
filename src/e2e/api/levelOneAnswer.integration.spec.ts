import { expect, test } from "@/e2e/resources/test"
import type { APIResponse } from "@playwright/test"
import { gameRead } from "@/e2e/resources/games"
import { gameApiPaths } from "@/e2e/resources/gameApiPaths"
import { createLevelOneScenario } from "@/e2e/resources/levelOneTestHelpers"
import {
  createTestRedisClient,
  subscribeToGameStateEvents,
} from "@/e2e/resources/redis"
import {
  createPlayerApiContext,
  type PlaywrightTestHost,
} from "@/e2e/resources/api"
import { gameSessionCreate } from "@/e2e/resources/games"
import { playerClaim } from "@/e2e/resources/players"
import { teamCreate } from "@/e2e/resources/teams"
import { TEST_FIXTURES } from "@/e2e/resources/fixtures"
import { redisKeys } from "@/game/api/redis/redisKeys"
import lyricCatalogue from "@/game/api/levelOne/level-1-christmas-carols-phrases.json" with { type: "json" }

function lyricFixture(id: string) {
  const lyric = lyricCatalogue.lyrics.find((entry) => entry.id === id)
  if (!lyric) throw new Error(`Missing lyric fixture ${id}`)
  return lyric
}

async function createMultiTeamLevelOneScenario(playwright: PlaywrightTestHost) {
  const fixture = await gameSessionCreate(playwright, {
    ...TEST_FIXTURES.game,
    cards: [
      ...TEST_FIXTURES.game.cards,
      { recipient: "Cara", identifier: "card-cara" },
      { recipient: "Dan", identifier: "card-dan" },
    ],
  })
  const playerSessions = await Promise.all(
    ["Alice", "Bob", "Cara", "Dan"].map(() =>
      createPlayerApiContext(playwright, fixture.session)
    )
  )
  const playerIds = await Promise.all(
    playerSessions.map(
      async (session, index) =>
        (
          await playerClaim(
            session,
            fixture.gameId,
            ["Alice", "Bob", "Cara", "Dan"][index]!
          )
        ).playerId
    )
  )
  const firstTeamId = (await teamCreate(playerSessions[0]!, fixture.gameId))
    .teamId
  const secondTeamId = (await teamCreate(playerSessions[2]!, fixture.gameId))
    .teamId
  for (const [index, session] of playerSessions.entries()) {
    const teamId = index < 2 ? firstTeamId : secondTeamId
    expect(
      (
        await session.post(gameApiPaths.teamPlayers(fixture.gameId, teamId))
      ).status()
    ).toBe(200)
    expect(
      (await session.post(gameApiPaths.ready(fixture.gameId))).status()
    ).toBe(200)
  }
  const before = await gameRead(fixture.session, fixture.gameId)
  expect(
    (
      await playerSessions[0]!.patch(`/api/v1/games/${fixture.gameId}`, {
        data: { level: 1, expectedRevision: before.game.revision },
      })
    ).status()
  ).toBe(200)
  for (const session of playerSessions) {
    expect(
      (await session.post(gameApiPaths.levelOneReady(fixture.gameId))).status()
    ).toBe(200)
  }

  const redis = createTestRedisClient()
  const now = Date.now()
  await redis.hset(
    redisKeys.levelOne(fixture.gameId),
    "roundStartedAt",
    new Date(now - 16_000).toISOString(),
    "roundEndsAt",
    new Date(now - 1_000).toISOString()
  )
  await gameRead(fixture.session, fixture.gameId)
  await redis.quit()

  return {
    ...fixture,
    playerSessions,
    playerIds,
    teamIds: [firstTeamId, secondTeamId],
    async dispose() {
      await Promise.all([
        fixture.session.dispose(),
        ...playerSessions.map((session) => session.dispose()),
      ])
    },
  }
}

test.describe("Level One answers", () => {
  test.setTimeout(60_000)
  let redis: ReturnType<typeof createTestRedisClient>
  let scenario: Awaited<ReturnType<typeof createLevelOneScenario>>

  test.beforeEach(async ({ playwright }) => {
    scenario = await createLevelOneScenario(playwright)
    redis = createTestRedisClient()
    await scenario.startRound()
  })

  test.afterEach(async () => {
    await redis.quit()
    await scenario.dispose()
  })

  test.describe("when both players answer the same lyric", () => {
    let aliceResponse: Awaited<ReturnType<typeof scenario.aliceSession.post>>
    let bobResponse: Awaited<ReturnType<typeof scenario.bobSession.post>>
    let state: Awaited<ReturnType<typeof gameRead>>

    test.beforeEach(async () => {
      const aliceLyric = await scenario.draw(scenario.aliceSession)
      const lyric = lyricFixture(aliceLyric.id)
      const now = Date.now()
      await Promise.all([
        redis.hset(
          redisKeys.levelOnePlayerActive(
            scenario.gameId,
            scenario.alicePlayerId
          ),
          "drawnAtMs",
          String(now),
          "drawnAt",
          new Date(now).toISOString()
        ),
        redis.hset(
          redisKeys.levelOnePlayerActive(scenario.gameId, scenario.bobPlayerId),
          "id",
          lyric.id,
          "title",
          lyric.carol,
          "prompt",
          lyric.prompt,
          "drawnAt",
          new Date(now).toISOString(),
          "drawnAtMs",
          String(now)
        ),
      ])

      aliceResponse = await scenario.aliceSession.post(
        gameApiPaths.levelOneAnswer(scenario.gameId),
        { data: { answer: lyric.answers[0] } }
      )
      bobResponse = await scenario.bobSession.post(
        gameApiPaths.levelOneAnswer(scenario.gameId),
        { data: { answer: lyric.answers[0] } }
      )
      state = await gameRead(scenario.roomSession, scenario.gameId)
    })

    test("attributes one score award to each player", async () => {
      expect(aliceResponse.status()).toBe(200)
      expect(bobResponse.status()).toBe(200)
      expect(await aliceResponse.json()).toMatchObject({
        correct: true,
        award: 150,
        tier: "gold",
      })
      expect(await bobResponse.json()).toMatchObject({
        correct: true,
        award: 150,
        tier: "gold",
      })
      expect(state.teams[0]!.score).toBe(300)
      expect(
        state.levels[1]!.players[scenario.alicePlayerId]!.answeredLyricIds
      ).toHaveLength(1)
      expect(
        state.levels[1]!.players[scenario.bobPlayerId]!.answeredLyricIds
      ).toHaveLength(1)
    })
  })

  test.describe("when an already answered lyric is submitted again", () => {
    let response: Awaited<ReturnType<typeof scenario.aliceSession.post>>
    let state: Awaited<ReturnType<typeof gameRead>>
    let scoreAfterFirstAnswer: number
    let revisionAfterFirstAnswer: number

    test.beforeEach(async () => {
      const lyric = await scenario.draw(scenario.aliceSession)
      const accepted = lyricFixture(lyric.id).answers[0]
      expect(
        (
          await scenario.aliceSession.post(
            gameApiPaths.levelOneAnswer(scenario.gameId),
            { data: { answer: accepted } }
          )
        ).status()
      ).toBe(200)
      const firstState = await gameRead(scenario.roomSession, scenario.gameId)
      scoreAfterFirstAnswer = firstState.teams[0]!.score
      revisionAfterFirstAnswer = firstState.game.revision
      await redis.hset(
        redisKeys.levelOnePlayerActive(scenario.gameId, scenario.alicePlayerId),
        "id",
        lyric.id,
        "title",
        lyricFixture(lyric.id).carol,
        "prompt",
        lyricFixture(lyric.id).prompt,
        "drawnAt",
        new Date().toISOString(),
        "drawnAtMs",
        String(Date.now())
      )
      response = await scenario.aliceSession.post(
        gameApiPaths.levelOneAnswer(scenario.gameId),
        { data: { answer: accepted } }
      )
      state = await gameRead(scenario.roomSession, scenario.gameId)
    })

    test("consumes the duplicate slot without awarding twice", async () => {
      expect(response.status()).toBe(200)
      await expect(response.json()).resolves.toMatchObject({
        correct: false,
        award: 0,
        teamScore: scoreAfterFirstAnswer,
        tier: null,
      })
      expect(state.teams[0]!.score).toBe(scoreAfterFirstAnswer)
      expect(state.game.revision).toBe(revisionAfterFirstAnswer + 1)
      expect(
        state.levels[1]!.players[scenario.alicePlayerId]!.answeredLyricIds
      ).toHaveLength(1)
      expect(
        state.levels[1]!.players[scenario.alicePlayerId]!.activeLyric
      ).toBeNull()
    })
  })

  test.describe("when an answer crosses an exact speed tier boundary", () => {
    let response: Awaited<ReturnType<typeof scenario.aliceSession.post>>

    test.beforeEach(async () => {
      const lyric = await scenario.draw(scenario.aliceSession)
      const drawnAtMs = Date.now() - 5_000
      await redis.hset(
        redisKeys.levelOnePlayerActive(scenario.gameId, scenario.alicePlayerId),
        "drawnAt",
        new Date(drawnAtMs).toISOString(),
        "drawnAtMs",
        String(drawnAtMs)
      )
      response = await scenario.aliceSession.post(
        gameApiPaths.levelOneAnswer(scenario.gameId),
        { data: { answer: lyricFixture(lyric.id).answers[0] } }
      )
    })

    test("awards the later 125-point bucket", async () => {
      expect(response.status()).toBe(200)
      expect(await response.json()).toMatchObject({
        correct: true,
        award: 125,
        tier: "teal",
      })
    })
  })

  test.describe("when an answer is incorrect", () => {
    let response: Awaited<ReturnType<typeof scenario.aliceSession.post>>
    let state: Awaited<ReturnType<typeof gameRead>>
    let beforeRevision: number
    let hasEvent: boolean

    test.beforeEach(async () => {
      await scenario.draw(scenario.aliceSession)
      beforeRevision = (await gameRead(scenario.roomSession, scenario.gameId))
        .game.revision
      const subscriber = await subscribeToGameStateEvents(scenario.gameId)
      response = await scenario.aliceSession.post(
        gameApiPaths.levelOneAnswer(scenario.gameId),
        { data: { answer: "definitely not a carol" } }
      )
      hasEvent = await subscriber.hasMessageAfterPing()
      await subscriber.close()
      state = await gameRead(scenario.roomSession, scenario.gameId)
    })

    test("does not mutate score, active lyric, revision, or publish", async () => {
      expect(response.status()).toBe(200)
      await expect(response.json()).resolves.toMatchObject({
        correct: false,
        award: 0,
        teamScore: 0,
        tier: null,
      })
      expect(state.game.revision).toBe(beforeRevision)
      expect(state.teams[0]!.score).toBe(0)
      expect(
        state.levels[1]!.players[scenario.alicePlayerId]!.activeLyric
      ).not.toBeNull()
      expect(hasEvent).toBe(false)
    })
  })

  test.describe("when completing the catalogue across multiple teams", () => {
    let multiTeam: Awaited<ReturnType<typeof createMultiTeamLevelOneScenario>>
    let response: APIResponse
    let state: Awaited<ReturnType<typeof gameRead>>

    test.beforeEach(async ({ playwright }) => {
      multiTeam = await createMultiTeamLevelOneScenario(playwright)
      const finalLyric = lyricCatalogue.lyrics.at(-1)!
      const answeredIds = lyricCatalogue.lyrics.slice(0, -1).map(({ id }) => id)
      for (const [index, playerId] of multiTeam.playerIds.entries()) {
        const ids =
          index < multiTeam.playerIds.length - 1
            ? lyricCatalogue.lyrics.map(({ id }) => id)
            : answeredIds
        await redis.sadd(
          redisKeys.levelOnePlayerAnswered(multiTeam.gameId, playerId),
          ...ids
        )
      }
      const finalPlayerId = multiTeam.playerIds.at(-1)!
      const now = Date.now()
      await redis.hset(
        redisKeys.levelOnePlayerActive(multiTeam.gameId, finalPlayerId),
        "id",
        finalLyric.id,
        "title",
        finalLyric.carol,
        "prompt",
        finalLyric.prompt,
        "drawnAt",
        new Date(now).toISOString(),
        "drawnAtMs",
        String(now)
      )
      response = await multiTeam.playerSessions
        .at(-1)!
        .post(gameApiPaths.levelOneAnswer(multiTeam.gameId), {
          data: { answer: finalLyric.answers[0] },
        })
      state = await gameRead(multiTeam.session, multiTeam.gameId)
    })

    test.afterEach(async () => multiTeam.dispose())

    test("awards one 500-point bonus to every eligible team only after all players finish", async () => {
      expect(response.status()).toBe(200)
      await expect(response.json()).resolves.toMatchObject({
        award: 650,
        teamScore: 650,
      })
      for (const teamId of multiTeam.teamIds) {
        expect(state.levels[1]!.completionBonusAwardedByTeamId[teamId]).toBe(
          true
        )
      }
      expect(
        state.teams.map(({ teamId, score }) => ({ teamId, score }))
      ).toEqual(
        expect.arrayContaining([
          { teamId: multiTeam.teamIds[0], score: 500 },
          { teamId: multiTeam.teamIds[1], score: 650 },
        ])
      )
    })

    test("does not award either completion bonus again on retry", async () => {
      const finalLyric = lyricCatalogue.lyrics.at(-1)!
      const finalPlayerId = multiTeam.playerIds.at(-1)!
      const now = Date.now()
      await redis.hset(
        redisKeys.levelOnePlayerActive(multiTeam.gameId, finalPlayerId),
        "id",
        finalLyric.id,
        "title",
        finalLyric.carol,
        "prompt",
        finalLyric.prompt,
        "drawnAt",
        new Date(now).toISOString(),
        "drawnAtMs",
        String(now)
      )
      const retry = await multiTeam.playerSessions
        .at(-1)!
        .post(gameApiPaths.levelOneAnswer(multiTeam.gameId), {
          data: { answer: finalLyric.answers[0] },
        })
      expect(retry.status()).toBe(410)
      await expect(retry.json()).resolves.toMatchObject({
        error: "ROUND_EXPIRED",
      })
      const retriedState = await gameRead(multiTeam.session, multiTeam.gameId)
      expect(
        retriedState.teams.map(({ teamId, score }) => ({ teamId, score }))
      ).toEqual(
        expect.arrayContaining([
          { teamId: multiTeam.teamIds[0], score: 500 },
          { teamId: multiTeam.teamIds[1], score: 650 },
        ])
      )
    })
  })

  test.describe("when every player answers every lyric", () => {
    let state: Awaited<ReturnType<typeof gameRead>>
    let earnedPoints: number
    let qualifyingAwards: number[]

    test.beforeEach(async () => {
      earnedPoints = 0
      qualifyingAwards = []
      for (const player of [scenario.aliceSession, scenario.bobSession]) {
        for (let index = 0; index < lyricCatalogue.lyrics.length; index += 1) {
          const lyric = await scenario.draw(player)
          const answer = await player.post(
            gameApiPaths.levelOneAnswer(scenario.gameId),
            { data: { answer: lyricFixture(lyric.id).answers[0] } }
          )
          expect(answer.status()).toBe(200)
          const award = Number((await answer.json()).award)
          earnedPoints += award
          if (award > 150) qualifyingAwards.push(award)
        }
      }
      state = await gameRead(scenario.roomSession, scenario.gameId)
    })

    test("awards the zero-pass team bonus exactly once", () => {
      const level = state.levels[1]!
      expect(
        level.players[scenario.alicePlayerId]!.answeredLyricIds
      ).toHaveLength(lyricCatalogue.lyrics.length)
      expect(
        level.players[scenario.bobPlayerId]!.answeredLyricIds
      ).toHaveLength(lyricCatalogue.lyrics.length)
      expect(level.completionBonusAwardedByTeamId[scenario.teamId]).toBe(true)
      expect(state.teams[0]!.score).toBe(earnedPoints)
      expect(qualifyingAwards).toHaveLength(1)
      expect(qualifyingAwards[0]).toBeGreaterThanOrEqual(575)
      expect(qualifyingAwards[0]).toBeLessThanOrEqual(650)
    })
  })
})
