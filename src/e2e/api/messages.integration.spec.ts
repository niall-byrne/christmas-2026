import { expect, test } from "@/e2e/resources/test"
import type { APIRequestContext } from "@playwright/test"
import { ApiErrorCode, GameEventType } from "@/contracts/game/api/data"
import {
  createApiContext,
  createPlayerApiContext,
  type PlaywrightTestHost,
} from "@/e2e/resources/api"
import { gameSessionCreate, gameRead } from "@/e2e/resources/games"
import { playerClaim } from "@/e2e/resources/players"
import {
  createTestRedisClient,
  subscribeToGameStateEvents,
} from "@/e2e/resources/redis"
import { TEST_FIXTURES as SHARED_TEST_FIXTURES } from "@/e2e/resources/fixtures"
import { teamCreate } from "@/e2e/resources/teams"
import { redisKeys } from "@/game/api/redis/redisKeys"

test.describe("Game message endpoint", () => {
  const sessions: APIRequestContext[] = []
  const redisClients: ReturnType<typeof createTestRedisClient>[] = []
  const subscribers: Awaited<ReturnType<typeof subscribeToGameStateEvents>>[] =
    []
  const TEST_FIXTURES = {
    message: "A message for the game",
    maximumLengthMessage: "😀".repeat(160),
  } as const

  let gameId: string
  let playwrightHost: PlaywrightTestHost
  let roomSession: APIRequestContext
  let playerSession: APIRequestContext
  let playerId: string

  test.beforeEach(async ({ playwright }) => {
    playwrightHost = playwright
    const fixture = await gameSessionCreate(playwrightHost)
    gameId = fixture.gameId
    roomSession = fixture.session
    sessions.push(roomSession)

    playerSession = await createPlayerApiContext(playwright, roomSession)
    sessions.push(playerSession)
    const player = await playerClaim(playerSession, gameId)
    playerId = player.playerId
  })

  test.afterEach(async () => {
    await Promise.all([
      ...sessions.splice(0).map((session) => session.dispose()),
      ...redisClients.splice(0).map((client) => client.quit()),
      ...subscribers.splice(0).map((subscriber) => subscriber.close()),
    ])
  })

  function createTrackedRedisClient() {
    const client = createTestRedisClient()
    redisClients.push(client)
    return client
  }

  async function createTrackedSubscriber(gameId: string) {
    const subscriber = await subscribeToGameStateEvents(gameId)
    subscribers.push(subscriber)
    return subscriber
  }

  function messagePath() {
    return `/api/v1/games/${gameId}/messages`
  }

  async function createTrackedSession() {
    const session = await createPlayerApiContext(playwrightHost, roomSession)
    sessions.push(session)
    return session
  }

  test.describe("when an identified player sends a valid message", () => {
    let responseStatus: number
    let responseBody: unknown
    let event: unknown
    let revisionBefore: number
    let revisionAfter: number
    let subscriber: Awaited<ReturnType<typeof subscribeToGameStateEvents>>

    test.beforeEach(async () => {
      revisionBefore = (await gameRead(roomSession, gameId)).game.revision
      subscriber = await createTrackedSubscriber(gameId)
      const response = await playerSession.post(messagePath(), {
        data: { text: `  ${TEST_FIXTURES.message}  ` },
      })
      responseStatus = response.status()
      responseBody = await response.json()
      event = await subscriber.nextMessage()
      revisionAfter = (await gameRead(roomSession, gameId)).game.revision
    })

    test("returns an accepted response with an event identifier", () => {
      expect(responseStatus).toBe(202)
      expect(responseBody).toMatchObject({
        ok: true,
        id: expect.any(String),
        sentAt: expect.any(String),
      })
    })

    test("parses the Redis sender tuple into the complete event shape", () => {
      expect(event).toEqual({
        type: GameEventType.MESSAGE_SENT,
        data: {
          id: expect.any(String),
          gameId,
          sender: {
            id: playerId,
            name: SHARED_TEST_FIXTURES.player.name,
            teamId: null,
            teamName: null,
            teamColor: null,
          },
          text: TEST_FIXTURES.message,
          sentAt: expect.any(String),
        },
      })
    })

    test("does not change game revision", () => {
      expect(revisionAfter).toBe(revisionBefore)
    })
  })

  test.describe("when a room member has no player identity", () => {
    let responseStatus: number
    let responseBody: unknown

    test.beforeEach(async () => {
      const response = await roomSession.post(messagePath(), {
        data: { text: TEST_FIXTURES.message },
      })
      responseStatus = response.status()
      responseBody = await response.json()
    })

    test("returns UNAUTHORIZED", () => {
      expect(responseStatus).toBe(401)
      expect(responseBody).toMatchObject({
        error: ApiErrorCode.UNAUTHORIZED,
      })
    })
  })

  test.describe("when a request has no room session", () => {
    let responseStatus: number
    let responseBody: unknown

    test.beforeEach(async () => {
      const anonymousSession = await createApiContext(playwrightHost)
      sessions.push(anonymousSession)
      const response = await anonymousSession.post(messagePath(), {
        data: { text: TEST_FIXTURES.message },
      })
      responseStatus = response.status()
      responseBody = await response.json()
    })

    test("rejects the request without revealing game data", () => {
      expect(responseStatus).toBe(401)
      expect(responseBody).toMatchObject({
        error: ApiErrorCode.UNAUTHORIZED,
      })
    })
  })

  test.describe("when the request body exceeds 2 KiB", () => {
    let responseStatus: number
    let responseBody: unknown

    test.beforeEach(async () => {
      const response = await playerSession.post(messagePath(), {
        data: { text: "x".repeat(2_100) },
      })
      responseStatus = response.status()
      responseBody = await response.json()
    })

    test("returns MESSAGE_TOO_LARGE", () => {
      expect(responseStatus).toBe(413)
      expect(responseBody).toMatchObject({
        error: ApiErrorCode.MESSAGE_TOO_LARGE,
      })
    })
  })

  test.describe("when the message text is longer than 160 code points", () => {
    let responseStatus: number
    let responseBody: unknown

    test.beforeEach(async () => {
      const response = await playerSession.post(messagePath(), {
        data: { text: "😀".repeat(161) },
      })
      responseStatus = response.status()
      responseBody = await response.json()
    })

    test("returns INVALID_MESSAGE", () => {
      expect(responseStatus).toBe(400)
      expect(responseBody).toMatchObject({
        error: ApiErrorCode.INVALID_MESSAGE,
      })
    })
  })

  test.describe("when the message text contains control characters", () => {
    let responseStatus: number
    let responseBody: unknown

    test.beforeEach(async () => {
      const response = await playerSession.post(messagePath(), {
        data: { text: "Hello\u0000world" },
      })
      responseStatus = response.status()
      responseBody = await response.json()
    })

    test("returns INVALID_MESSAGE", () => {
      expect(responseStatus).toBe(400)
      expect(responseBody).toMatchObject({
        error: ApiErrorCode.INVALID_MESSAGE,
      })
    })
  })

  test.describe("when the message text is exactly 160 Unicode code points", () => {
    let responseStatus: number
    let publishedEvent: unknown
    let subscriber: Awaited<ReturnType<typeof subscribeToGameStateEvents>>

    test.beforeEach(async () => {
      subscriber = await createTrackedSubscriber(gameId)
      const response = await playerSession.post(messagePath(), {
        data: { text: TEST_FIXTURES.maximumLengthMessage },
      })
      responseStatus = response.status()
      if (responseStatus === 202) {
        publishedEvent = await subscriber.nextMessage()
      }
    })

    test("accepts and publishes the full message", () => {
      expect(responseStatus).toBe(202)
      expect(publishedEvent).toMatchObject({
        type: GameEventType.MESSAGE_SENT,
        data: { text: TEST_FIXTURES.maximumLengthMessage },
      })
    })
  })

  test.describe("when the player has exceeded the send limit", () => {
    let statuses: number[]
    let retryAfter: string | null
    let lastResponseBody: unknown
    let rateLimitedMessagePublished: boolean
    let subscriber: Awaited<ReturnType<typeof subscribeToGameStateEvents>>

    test.beforeEach(async () => {
      subscriber = await createTrackedSubscriber(gameId)
      const responses = []
      for (let attempt = 0; attempt < 6; attempt += 1) {
        responses.push(
          await playerSession.post(messagePath(), {
            data: { text: `${TEST_FIXTURES.message} ${attempt}` },
          })
        )
      }
      statuses = responses.map((response) => response.status())
      retryAfter = responses[5]?.headers()["retry-after"] ?? null
      lastResponseBody = await responses[5]?.json()
      for (let attempt = 0; attempt < 5; attempt += 1) {
        await subscriber.nextMessage()
      }
      rateLimitedMessagePublished = await subscriber.hasMessageAfterPing()
    })

    test("allows five sends and rejects the sixth", () => {
      expect(statuses).toEqual([202, 202, 202, 202, 202, 429])
      expect(lastResponseBody).toMatchObject({
        error: ApiErrorCode.RATE_LIMITED,
      })
    })

    test("returns a positive Retry-After value", () => {
      expect(Number(retryAfter)).toBeGreaterThanOrEqual(1)
    })

    test("does not publish the rate-limited message", () => {
      expect(rateLimitedMessagePublished).toBe(false)
    })
  })

  test.describe("when sender metadata is changed in the request body", () => {
    let event: unknown
    let assignmentStatus: number
    let responseStatus: number

    test.beforeEach(async () => {
      const team = await teamCreate(roomSession, gameId)
      const assignment = await playerSession.post(
        `/api/v1/games/${gameId}/teams/${team.teamId}/players`
      )
      assignmentStatus = assignment.status()
      const subscriber = await createTrackedSubscriber(gameId)
      const response = await playerSession.post(messagePath(), {
        data: {
          text: TEST_FIXTURES.message,
          sender: { id: "spoofed", name: "Spoofed" },
          name: "Spoofed",
          teamId: null,
        },
      })
      responseStatus = response.status()
      event = await subscriber.nextMessage()
    })

    test("uses sender and team details from Redis", () => {
      expect(assignmentStatus).toBe(200)
      expect(responseStatus).toBe(202)
      expect(event).toMatchObject({
        type: "game.message.sent",
        data: {
          sender: {
            id: playerId,
            name: SHARED_TEST_FIXTURES.player.name,
            teamId: expect.any(String),
            teamName: SHARED_TEST_FIXTURES.team.name,
            teamColor: SHARED_TEST_FIXTURES.team.color.toLowerCase(),
          },
        },
      })
    })
  })

  test.describe("when two players send messages in the same game", () => {
    let secondPlayerSession: APIRequestContext
    let secondPlayerId: string
    let receivedEvents: unknown[]
    let responseStatuses: number[]

    test.beforeEach(async () => {
      secondPlayerSession = await createTrackedSession()
      const secondPlayer = await playerClaim(secondPlayerSession, gameId, "Bob")
      secondPlayerId = secondPlayer.playerId
      const subscriber = await createTrackedSubscriber(gameId)
      const firstResponse = await playerSession.post(messagePath(), {
        data: { text: `${TEST_FIXTURES.message} one` },
      })
      const secondResponse = await secondPlayerSession.post(messagePath(), {
        data: { text: `${TEST_FIXTURES.message} two` },
      })
      responseStatuses = [firstResponse.status(), secondResponse.status()]
      receivedEvents = [
        await subscriber.nextMessage(),
        await subscriber.nextMessage(),
      ]
    })

    test("accepts messages from both players", () => {
      expect(responseStatuses).toEqual([202, 202])
    })

    test("publishes the first message with its canonical player identity", () => {
      expect(receivedEvents[0]).toMatchObject({
        type: GameEventType.MESSAGE_SENT,
        data: {
          sender: {
            id: playerId,
            name: SHARED_TEST_FIXTURES.player.name,
            teamId: null,
            teamName: null,
            teamColor: null,
          },
          text: `${TEST_FIXTURES.message} one`,
        },
      })
    })

    test("publishes the second message with its canonical player identity", () => {
      expect(receivedEvents[1]).toMatchObject({
        type: GameEventType.MESSAGE_SENT,
        data: {
          sender: {
            id: secondPlayerId,
            name: "Bob",
            teamId: null,
            teamName: null,
            teamColor: null,
          },
          text: `${TEST_FIXTURES.message} two`,
        },
      })
    })
  })

  test.describe("when the player record is removed after the cookie is issued", () => {
    let responseStatus: number
    let responseBody: unknown

    test.beforeEach(async () => {
      const redis = createTrackedRedisClient()
      await Promise.all([
        redis.del(redisKeys.gamePlayer(gameId, playerId)),
        redis.srem(redisKeys.players(gameId), playerId),
      ])
      const response = await playerSession.post(messagePath(), {
        data: { text: TEST_FIXTURES.message },
      })
      responseStatus = response.status()
      responseBody = await response.json()
    })

    test("rejects the stale player identity", () => {
      expect(responseStatus).toBe(401)
      expect(responseBody).toMatchObject({
        error: ApiErrorCode.UNAUTHORIZED,
      })
    })
  })
})
