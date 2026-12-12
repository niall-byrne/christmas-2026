import { expect, test } from "@/e2e/resources/test"
import type { APIRequestContext } from "@playwright/test"
import { ApiErrorCode, type GameReadResponse } from "@/contracts/game/api/data"
import {
  captureResponse,
  createApiContext,
  createPlayerApiContext,
  requireGameSession,
  sendRequest,
} from "@/e2e/resources/api"
import {
  captureGameMutation,
  gameSessionCreate,
  gameRead,
} from "@/e2e/resources/games"
import { playerClaim } from "@/e2e/resources/players"
import { createTestRedisClient } from "@/e2e/resources/redis"
import { teamCreate } from "@/e2e/resources/teams"
import { TEST_FIXTURES } from "@/e2e/resources/fixtures"
import { redisKeys } from "@/game/api/redis/redisKeys"

test.describe("Player API endpoints", () => {
  const MISSING_ENTITY_ID = "000000000000000000000000"

  const GAME_WITH_THREE_PLAYERS = {
    ...TEST_FIXTURES.game,
    cards: [
      ...TEST_FIXTURES.game.cards,
      { recipient: "Cara", identifier: "card-cara" },
    ],
  }
  const GAME_WITH_FOUR_PLAYERS = {
    ...GAME_WITH_THREE_PLAYERS,
    cards: [
      ...GAME_WITH_THREE_PLAYERS.cards,
      { recipient: "Dan", identifier: "card-dan" },
    ],
  }

  function playersPath(gameId: string) {
    return `/api/v1/games/${gameId}/players`
  }

  function readyPath(gameId: string) {
    return `${playersPath(gameId)}/ready`
  }

  function teamPlayersPath(gameId: string, teamId: string) {
    return `/api/v1/games/${gameId}/teams/${teamId}/players`
  }

  function teamPath(gameId: string, teamId: string) {
    return `/api/v1/games/${gameId}/teams/${teamId}`
  }

  function removeVotePath(gameId: string, playerId: string) {
    return `${playersPath(gameId)}/${playerId}/remove-vote`
  }

  async function setInvalidRevision(
    gameId: string,
    redis = createTestRedisClient()
  ) {
    await redis.hset(
      redisKeys.game(gameId),
      "revision",
      TEST_FIXTURES.redis.invalidRevision
    )
    return redis
  }

  test.describe("POST /api/v1/games/:gameId/players", () => {
    test.describe("requests without a valid game session", () => {
      let session: APIRequestContext | undefined
      let anonymousSession: APIRequestContext | undefined
      let scenario: { status: number; body: unknown }

      test.beforeEach(async ({ playwright }) => {
        const fixture = await gameSessionCreate(playwright)
        session = fixture.session
        anonymousSession = await createApiContext(playwright)
        scenario = await captureResponse(
          await sendRequest(
            anonymousSession,
            playersPath(fixture.gameId),
            "post",
            TEST_FIXTURES.player
          )
        )
      })

      test.afterEach(async () => {
        await session?.dispose()
        await anonymousSession?.dispose()
      })

      test("returns unauthorized", () => {
        expect(scenario.status).toBe(401)
        expect(scenario.body).toMatchObject({
          error: ApiErrorCode.UNAUTHORIZED,
        })
      })
    })

    test.describe("requests with a valid game session", () => {
      let session: APIRequestContext | undefined
      let gameId: string

      test.beforeEach(async ({ playwright }) => {
        const fixture = await gameSessionCreate(playwright)
        session = fixture.session
        gameId = fixture.gameId
      })

      test.afterEach(async () => {
        await session?.dispose()
      })

      test("claims an unassigned player and reserves the recipient name", async () => {
        const activeSession = requireGameSession(session)
        const response = await activeSession.post(playersPath(gameId), {
          data: TEST_FIXTURES.player,
        })
        const result = await captureGameMutation(
          activeSession,
          gameId,
          response
        )
        expect(result.responseStatus).toBe(201)
        expect(result.responseBody).toMatchObject({
          name: TEST_FIXTURES.player.name,
          teamId: null,
        })
        expect(result.gameState).toMatchObject({
          players: [
            {
              name: TEST_FIXTURES.player.name,
              teamId: null,
            },
          ],
          teams: [],
          lobby: {
            readinessByPlayerId: {
              [result.gameState.players[0]!.playerId]: false,
            },
          },
        })
        expect(
          Object.values(result.gameState.lobby.readinessByPlayerId)
        ).toEqual([false])
      })

      test("resolves a case-insensitive name to its canonical spelling", async ({
        playwright,
      }) => {
        const roomSession = requireGameSession(session)
        const isolatedSession = await createPlayerApiContext(
          playwright,
          roomSession
        )
        const response = await isolatedSession.post(playersPath(gameId), {
          data: { name: "  alice  " },
        })
        expect(response.status()).toBe(201)
        expect(await response.json()).toMatchObject({
          name: TEST_FIXTURES.player.name,
          teamId: null,
        })
        await isolatedSession.dispose()
      })

      test("rejects a name that is not a game recipient without changing state", async ({
        playwright,
      }) => {
        const roomSession = requireGameSession(session)
        const isolatedSession = await createPlayerApiContext(
          playwright,
          roomSession
        )
        const revision = (await gameRead(roomSession, gameId)).game.revision
        const response = await isolatedSession.post(playersPath(gameId), {
          data: { name: "Not a recipient" },
        })
        expect(response.status()).toBe(422)
        expect(await response.json()).toMatchObject({
          error: ApiErrorCode.RECIPIENT_NOT_FOUND,
        })
        expect((await gameRead(roomSession, gameId)).game.revision).toBe(
          revision
        )
        await isolatedSession.dispose()
      })
    })

    test.describe("when a new player claims a name after the game starts", () => {
      const TEST_FIXTURES = { latePlayerName: "Cara" } as const

      let session: APIRequestContext | undefined
      let secondPlayerSession: APIRequestContext | undefined
      let latePlayerSession: APIRequestContext | undefined
      let scenario: { status: number; body: unknown }
      let stateBeforeClaim: Awaited<ReturnType<typeof gameRead>>
      let stateAfterClaim: Awaited<ReturnType<typeof gameRead>>

      test.beforeEach(async ({ playwright }) => {
        const fixture = await gameSessionCreate(
          playwright,
          GAME_WITH_THREE_PLAYERS
        )
        session = fixture.session
        const teamId = (await teamCreate(session, fixture.gameId)).teamId
        await playerClaim(session, fixture.gameId, "Alice")
        secondPlayerSession = await createPlayerApiContext(playwright, session)
        await playerClaim(secondPlayerSession, fixture.gameId, "Bob")
        expect(
          (await session.post(teamPlayersPath(fixture.gameId, teamId))).status()
        ).toBe(200)
        expect(
          (
            await secondPlayerSession.post(
              teamPlayersPath(fixture.gameId, teamId)
            )
          ).status()
        ).toBe(200)
        expect((await session.post(readyPath(fixture.gameId))).status()).toBe(
          200
        )
        expect(
          (await secondPlayerSession.post(readyPath(fixture.gameId))).status()
        ).toBe(200)

        const lobby = await gameRead(session, fixture.gameId)
        const start = await session.patch(`/api/v1/games/${fixture.gameId}`, {
          data: { level: 1, expectedRevision: lobby.game.revision },
        })
        expect(start.status()).toBe(200)
        stateBeforeClaim = await gameRead(session, fixture.gameId)

        latePlayerSession = await createPlayerApiContext(playwright, session)
        scenario = await captureResponse(
          await latePlayerSession.post(playersPath(fixture.gameId), {
            data: { name: TEST_FIXTURES.latePlayerName },
          })
        )
        stateAfterClaim = await gameRead(session, fixture.gameId)
      })

      test.afterEach(async () => {
        await latePlayerSession?.dispose()
        await secondPlayerSession?.dispose()
        await session?.dispose()
      })

      test("rejects the claim without changing game state", () => {
        expect(scenario.status).toBe(409)
        expect(scenario.body).toMatchObject({
          error: ApiErrorCode.GAME_NOT_IN_LOBBY,
        })
        expect(stateAfterClaim).toEqual(stateBeforeClaim)
      })
    })

    test.describe("when the stored revision is invalid", () => {
      let session: APIRequestContext | undefined
      let redis: ReturnType<typeof createTestRedisClient>
      let gameId: string
      let scenario: { status: number; body: unknown }
      let playerIds: string[]
      let playerNames: string[]

      test.beforeEach(async ({ playwright }) => {
        const fixture = await gameSessionCreate(playwright)
        gameId = fixture.gameId
        session = fixture.session
        redis = await setInvalidRevision(gameId)
        scenario = await captureResponse(
          await session.post(playersPath(gameId), {
            data: TEST_FIXTURES.player,
          })
        )
        playerIds = await redis.smembers(redisKeys.players(gameId))
        playerNames = await redis.smembers(redisKeys.playerNames(gameId))
      })

      test.afterEach(async () => {
        await redis.quit()
        await session?.dispose()
      })

      test("does not create a partial player claim", async () => {
        expect(scenario.status).toBe(500)
        expect(scenario.body).toMatchObject({
          error: ApiErrorCode.INTERNAL_SERVER_ERROR,
        })
        expect(playerIds).toEqual([])
        expect(playerNames).toEqual([])
        await expect(
          redis.keys(`${redisKeys.game(gameId)}:player:*`)
        ).resolves.toEqual([])
      })
    })

    test.describe("when the stored game level is missing", () => {
      let session: APIRequestContext | undefined
      let redis: ReturnType<typeof createTestRedisClient>
      let gameId: string
      let scenario: { status: number; body: unknown }

      test.beforeEach(async ({ playwright }) => {
        const fixture = await gameSessionCreate(playwright)
        gameId = fixture.gameId
        session = fixture.session
        redis = createTestRedisClient()
        await redis.hdel(redisKeys.game(gameId), "level")
        scenario = await captureResponse(
          await session.post(playersPath(gameId), {
            data: TEST_FIXTURES.player,
          })
        )
      })

      test.afterEach(async () => {
        await redis.quit()
        await session?.dispose()
      })

      test("rejects the claim as invalid game state", async () => {
        expect(scenario.status).toBe(500)
        expect(scenario.body).toMatchObject({
          error: ApiErrorCode.INTERNAL_SERVER_ERROR,
        })
        await expect(
          redis.smembers(redisKeys.players(gameId))
        ).resolves.toEqual([])
        await expect(
          redis.smembers(redisKeys.playerNames(gameId))
        ).resolves.toEqual([])
        await expect(
          redis.keys(`${redisKeys.game(gameId)}:player:*`)
        ).resolves.toEqual([])
      })
    })

    test.describe("when the player index has the wrong Redis type", () => {
      let session: APIRequestContext | undefined
      let redis: ReturnType<typeof createTestRedisClient>
      let gameId: string
      let gameBefore: Record<string, string>
      let scenario: { status: number; body: unknown }
      let playerNames: string[]

      test.beforeEach(async ({ playwright }) => {
        const fixture = await gameSessionCreate(playwright)
        gameId = fixture.gameId
        session = fixture.session
        redis = createTestRedisClient()
        gameBefore = await redis.hgetall(redisKeys.game(gameId))
        await redis.set(
          redisKeys.players(gameId),
          TEST_FIXTURES.redis.wrongTypeValue
        )
        scenario = await captureResponse(
          await session.post(playersPath(gameId), {
            data: TEST_FIXTURES.player,
          })
        )
        playerNames = await redis.smembers(redisKeys.playerNames(gameId))
      })

      test.afterEach(async () => {
        await redis.quit()
        await session?.dispose()
      })

      test("leaves all player-claim state unchanged", async () => {
        expect(scenario.status).toBe(500)
        expect(scenario.body).toMatchObject({
          error: ApiErrorCode.INTERNAL_SERVER_ERROR,
        })
        expect(await redis.hgetall(redisKeys.game(gameId))).toEqual(gameBefore)
        expect(await redis.get(redisKeys.players(gameId))).toBe(
          TEST_FIXTURES.redis.wrongTypeValue
        )
        expect(playerNames).toEqual([])
        await expect(
          redis.keys(`${redisKeys.game(gameId)}:player:*`)
        ).resolves.toEqual([])
      })
    })

    test.describe("when the caller already has a claim", () => {
      let session: APIRequestContext | undefined
      let gameId: string
      let scenario: { status: number; body: unknown }
      let playerId: string
      let revision: number

      test.beforeEach(async ({ playwright }) => {
        const fixture = await gameSessionCreate(playwright)
        gameId = fixture.gameId
        session = fixture.session
        const initialClaim = await session.post(playersPath(gameId), {
          data: TEST_FIXTURES.player,
        })
        expect(initialClaim.status()).toBe(201)
        const initialState = await gameRead(session, gameId)
        playerId = initialState.players[0]!.playerId
        revision = initialState.game.revision
        scenario = await captureResponse(
          await session.post(playersPath(gameId), {
            data: TEST_FIXTURES.player,
          })
        )
      })

      test.afterEach(async () => {
        await session?.dispose()
      })

      test("returns the existing claim for an idempotent retry", () => {
        expect(scenario.status).toBe(200)
        expect(scenario.body).toMatchObject({
          playerId,
          name: TEST_FIXTURES.player.name,
          teamId: null,
        })
        return expect(
          gameRead(requireGameSession(session), gameId)
        ).resolves.toMatchObject({ game: { revision } })
      })

      test("rejects claiming a second name with the same identity", async () => {
        const response = await requireGameSession(session).post(
          playersPath(gameId),
          { data: { name: "Bob" } }
        )
        expect(response.status()).toBe(409)
        expect(await response.json()).toMatchObject({
          error: ApiErrorCode.PLAYER_IDENTITY_EXISTS,
        })
      })
    })

    test.describe("when two players claim the same available name", () => {
      let roomSession: APIRequestContext | undefined
      let claimSessions: APIRequestContext[] = []
      let gameId: string
      let revisionBeforeClaims: number
      let responses: Awaited<ReturnType<APIRequestContext["post"]>>[]
      let finalRevision: number

      test.beforeEach(async ({ playwright }) => {
        const fixture = await gameSessionCreate(playwright)
        gameId = fixture.gameId
        roomSession = fixture.session
        claimSessions = await Promise.all([
          createPlayerApiContext(playwright, roomSession),
          createPlayerApiContext(playwright, roomSession),
        ])
        revisionBeforeClaims = (await gameRead(roomSession, gameId)).game
          .revision
        responses = await Promise.all(
          claimSessions.map((claimSession) =>
            claimSession.post(playersPath(gameId), {
              data: TEST_FIXTURES.player,
            })
          )
        )
        finalRevision = (await gameRead(roomSession, gameId)).game.revision
      })

      test.afterEach(async () => {
        await Promise.all(
          claimSessions.map((claimSession) => claimSession.dispose())
        )
        await roomSession?.dispose()
      })

      test("allows exactly one claim to succeed", async () => {
        expect(responses.map((response) => response.status()).sort()).toEqual([
          201, 409,
        ])
        const conflict = responses.find((response) => response.status() === 409)
        expect(conflict).toBeDefined()
        expect(await conflict?.json()).toMatchObject({
          error: ApiErrorCode.NAME_NOT_AVAILABLE,
        })
        expect(finalRevision).toBe(revisionBeforeClaims + 1)
      })
    })
  })

  test.describe("POST /api/v1/games/:gameId/teams/:teamId/players", () => {
    test.describe("when a claimed player joins a team", () => {
      let session: APIRequestContext | undefined
      let gameId: string
      let teamId: string
      let scenario: {
        responseStatus: number
        responseBody: unknown
        gameState: unknown
        setCookie: string | undefined
      }

      test.beforeEach(async ({ playwright }) => {
        const fixture = await gameSessionCreate(playwright)
        gameId = fixture.gameId
        session = fixture.session
        teamId = (await teamCreate(session, gameId)).teamId
        await playerClaim(session, gameId, TEST_FIXTURES.player.name)
        const response = await session.post(teamPlayersPath(gameId, teamId))
        scenario = {
          ...(await captureGameMutation(session, gameId, response)),
          setCookie: response.headers()["set-cookie"],
        }
      })

      test.afterEach(async () => {
        await session?.dispose()
      })

      test("assigns the caller to the team", () => {
        expect(scenario.responseStatus).toBe(200)
        expect(scenario.responseBody).toMatchObject({ teamId })
        expect(scenario.gameState).toMatchObject({
          players: [
            expect.objectContaining({
              name: TEST_FIXTURES.player.name,
              teamId,
            }),
          ],
        })
        expect(scenario.setCookie).toContain(`game_player_${gameId}=`)
        expect(scenario.setCookie).toContain("Max-Age=34560000")
        expect(scenario.setCookie).toContain("HttpOnly")
      })
    })

    test.describe("when the caller has no player claim", () => {
      let session: APIRequestContext | undefined
      let playerSession: APIRequestContext | undefined
      let gameId: string
      let teamId: string
      let scenario: { status: number; body: unknown }

      test.beforeEach(async ({ playwright }) => {
        const fixture = await gameSessionCreate(playwright)
        gameId = fixture.gameId
        session = fixture.session
        teamId = (await teamCreate(session, gameId)).teamId
        playerSession = await createPlayerApiContext(playwright, session)
        scenario = await captureResponse(
          await playerSession.post(teamPlayersPath(gameId, teamId))
        )
      })

      test.afterEach(async () => {
        await playerSession?.dispose()
        await session?.dispose()
      })

      test("rejects the request", () => {
        expect(scenario.status).toBe(401)
        expect(scenario.body).toMatchObject({
          error: ApiErrorCode.UNAUTHORIZED,
        })
      })
    })

    test.describe("when the requested team does not exist", () => {
      let session: APIRequestContext | undefined
      let gameId: string
      let scenario: { status: number; body: unknown }

      test.beforeEach(async ({ playwright }) => {
        const fixture = await gameSessionCreate(playwright)
        gameId = fixture.gameId
        session = fixture.session
        await playerClaim(session, gameId, TEST_FIXTURES.player.name)
        scenario = await captureResponse(
          await session.post(teamPlayersPath(gameId, MISSING_ENTITY_ID))
        )
      })

      test.afterEach(async () => {
        await session?.dispose()
      })

      test("returns team not found", () => {
        expect(scenario.status).toBe(404)
        expect(scenario.body).toMatchObject({
          error: ApiErrorCode.TEAM_NOT_FOUND,
        })
      })
    })

    test.describe("when the game is no longer in the lobby", () => {
      let session: APIRequestContext | undefined
      let secondPlayerSession: APIRequestContext | undefined
      let gameId: string
      let teamId: string
      let scenario: { status: number; body: unknown }

      async function setupStartedLobby(
        playwright: Parameters<typeof gameSessionCreate>[0]
      ) {
        const fixture = await gameSessionCreate(playwright)
        gameId = fixture.gameId
        session = fixture.session
        teamId = (await teamCreate(session, gameId)).teamId
        await playerClaim(session, gameId, TEST_FIXTURES.player.name)
        secondPlayerSession = await createPlayerApiContext(playwright, session)
        await playerClaim(secondPlayerSession, gameId, "Bob")
        await session.post(teamPlayersPath(gameId, teamId))
        await secondPlayerSession.post(teamPlayersPath(gameId, teamId))
        await session.post(readyPath(gameId))
        await secondPlayerSession.post(readyPath(gameId))
        const before = await gameRead(session, gameId)
        const start = await session.patch(`/api/v1/games/${gameId}`, {
          data: { level: 1, expectedRevision: before.game.revision },
        })
        expect(start.status()).toBe(200)
        scenario = await captureResponse(
          await session.post(teamPlayersPath(gameId, teamId))
        )
      }

      test.beforeEach(async ({ playwright }) => {
        await setupStartedLobby(playwright)
      })

      test.afterEach(async () => {
        await secondPlayerSession?.dispose()
        await session?.dispose()
      })

      test("rejects the assignment", () => {
        expect(scenario.status).toBe(409)
        expect(scenario.body).toMatchObject({
          error: ApiErrorCode.GAME_NOT_IN_LOBBY,
        })
      })
    })

    test.describe("when the stored revision is invalid", () => {
      let session: APIRequestContext | undefined
      let redis: ReturnType<typeof createTestRedisClient>
      let gameId: string
      let teamId: string
      let playerId: string
      let playerBefore: Record<string, string>
      let scenario: { status: number; body: unknown }
      let teamMembers: string[]

      test.beforeEach(async ({ playwright }) => {
        const fixture = await gameSessionCreate(playwright)
        gameId = fixture.gameId
        session = fixture.session
        teamId = (await teamCreate(session, gameId)).teamId
        playerId = (
          await playerClaim(session, gameId, TEST_FIXTURES.player.name)
        ).playerId
        redis = createTestRedisClient()
        playerBefore = await redis.hgetall(
          redisKeys.gamePlayer(gameId, playerId)
        )
        await setInvalidRevision(gameId, redis)
        scenario = await captureResponse(
          await session.post(teamPlayersPath(gameId, teamId))
        )
        teamMembers = await redis.smembers(
          redisKeys.teamPlayers(gameId, teamId)
        )
      })

      test.afterEach(async () => {
        await redis.quit()
        await session?.dispose()
      })

      test("does not partially assign the player", async () => {
        expect(scenario.status).toBe(500)
        expect(scenario.body).toMatchObject({
          error: ApiErrorCode.INTERNAL_SERVER_ERROR,
        })
        expect(teamMembers).toEqual([])
        expect(
          await redis.hgetall(redisKeys.gamePlayer(gameId, playerId))
        ).toEqual(playerBefore)
      })
    })

    test.describe("when the team membership key has the wrong Redis type", () => {
      let session: APIRequestContext | undefined
      let redis: ReturnType<typeof createTestRedisClient>
      let gameId: string
      let teamId: string
      let playerId: string
      let playerBefore: Record<string, string>
      let membersKey: string
      let scenario: { status: number; body: unknown }

      test.beforeEach(async ({ playwright }) => {
        const fixture = await gameSessionCreate(playwright)
        gameId = fixture.gameId
        session = fixture.session
        teamId = (await teamCreate(session, gameId)).teamId
        playerId = (
          await playerClaim(session, gameId, TEST_FIXTURES.player.name)
        ).playerId
        redis = createTestRedisClient()
        playerBefore = await redis.hgetall(
          redisKeys.gamePlayer(gameId, playerId)
        )
        membersKey = redisKeys.teamPlayers(gameId, teamId)
        await redis.set(membersKey, TEST_FIXTURES.redis.wrongTypeValue)
        scenario = await captureResponse(
          await session.post(teamPlayersPath(gameId, teamId))
        )
      })

      test.afterEach(async () => {
        await redis.quit()
        await session?.dispose()
      })

      test("does not partially assign the player", async () => {
        expect(scenario.status).toBe(500)
        expect(scenario.body).toMatchObject({
          error: ApiErrorCode.INTERNAL_SERVER_ERROR,
        })
        expect(
          await redis.hgetall(redisKeys.gamePlayer(gameId, playerId))
        ).toEqual(playerBefore)
        expect(await redis.get(membersKey)).toBe(
          TEST_FIXTURES.redis.wrongTypeValue
        )
      })
    })

    test.describe("when the current team record is malformed", () => {
      let session: APIRequestContext | undefined
      let playerSession: APIRequestContext | undefined
      let secondPlayerSession: APIRequestContext | undefined
      let redis: ReturnType<typeof createTestRedisClient>
      let gameId: string
      let currentTeamId: string
      let destinationTeamId: string
      let playerId: string
      let destinationPlayerId: string
      let playerBefore: Record<string, string>
      let revisionBefore: string | null
      let currentTeamColor: string
      let currentTeamNormalizedName: string

      test.beforeEach(async ({ playwright }) => {
        const fixture = await gameSessionCreate(playwright)
        gameId = fixture.gameId
        session = fixture.session
        playerSession = await createPlayerApiContext(playwright, session)
        playerId = (
          await playerClaim(playerSession, gameId, TEST_FIXTURES.player.name)
        ).playerId
        currentTeamId = (await teamCreate(playerSession, gameId)).teamId
        secondPlayerSession = await createPlayerApiContext(playwright, session)
        destinationPlayerId = (
          await playerClaim(secondPlayerSession, gameId, "Bob")
        ).playerId
        const destinationTeam = await teamCreate(secondPlayerSession, gameId)
        destinationTeamId = destinationTeam.teamId
        const assignment = await playerSession.post(
          teamPlayersPath(gameId, currentTeamId)
        )
        expect(assignment.status()).toBe(200)
        redis = createTestRedisClient()
        playerBefore = await redis.hgetall(
          redisKeys.gamePlayer(gameId, playerId)
        )
        currentTeamColor = (await redis.hget(
          redisKeys.team(gameId, currentTeamId),
          "color"
        ))!
        currentTeamNormalizedName = (await redis.hget(
          redisKeys.team(gameId, currentTeamId),
          "normalized_name"
        ))!
        revisionBefore = await redis.hget(redisKeys.game(gameId), "revision")
      })

      test.afterEach(async () => {
        await redis.quit()
        await secondPlayerSession?.dispose()
        await playerSession?.dispose()
        await session?.dispose()
      })

      async function expectSwitchRejectedWithoutMutation() {
        const response = await playerSession!.post(
          teamPlayersPath(gameId, destinationTeamId)
        )
        expect(response.status()).toBe(500)
        expect(await response.json()).toMatchObject({
          error: ApiErrorCode.INTERNAL_SERVER_ERROR,
        })
        expect(
          await redis.hgetall(redisKeys.gamePlayer(gameId, playerId))
        ).toEqual(playerBefore)
        expect(
          await redis.smembers(redisKeys.teamPlayers(gameId, currentTeamId))
        ).toEqual([playerId])
        expect(
          await redis.smembers(redisKeys.teamPlayers(gameId, destinationTeamId))
        ).toEqual([destinationPlayerId])
        expect(await redis.hget(redisKeys.game(gameId), "revision")).toBe(
          revisionBefore
        )
      }

      test("rejects switching when the current team hash is missing", async () => {
        await redis.del(redisKeys.team(gameId, currentTeamId))

        await expectSwitchRejectedWithoutMutation()

        expect(await redis.exists(redisKeys.team(gameId, currentTeamId))).toBe(
          0
        )
      })

      test("rejects switching when the current team hash has the wrong type", async () => {
        await redis.set(
          redisKeys.team(gameId, currentTeamId),
          TEST_FIXTURES.redis.wrongTypeValue
        )

        await expectSwitchRejectedWithoutMutation()

        expect(await redis.get(redisKeys.team(gameId, currentTeamId))).toBe(
          TEST_FIXTURES.redis.wrongTypeValue
        )
      })

      test("rejects switching when the current team's color reservation is missing", async () => {
        await redis.srem(
          redisKeys.teamColors(gameId),
          currentTeamColor.toLowerCase()
        )

        await expectSwitchRejectedWithoutMutation()

        expect(await redis.exists(redisKeys.team(gameId, currentTeamId))).toBe(
          1
        )
        expect(
          await redis.sismember(redisKeys.teams(gameId), currentTeamId)
        ).toBe(1)
        expect(
          await redis.sismember(
            redisKeys.teamNames(gameId),
            currentTeamNormalizedName
          )
        ).toBe(1)
        expect(
          await redis.sismember(
            redisKeys.teamColors(gameId),
            currentTeamColor.toLowerCase()
          )
        ).toBe(0)
      })
    })
  })

  test.describe("DELETE /api/v1/games/:gameId/teams/:teamId/players", () => {
    test.describe("when a claimed player leaves a team", () => {
      let session: APIRequestContext | undefined
      let redis: ReturnType<typeof createTestRedisClient>
      let gameId: string
      let teamId: string
      let scenario: {
        responseStatus: number
        responseBody: unknown
        gameState: GameReadResponse
      }
      let team: Record<string, string>
      let playerId: string
      let revisionBeforeLeave: number

      test.beforeEach(async ({ playwright }) => {
        const fixture = await gameSessionCreate(playwright)
        gameId = fixture.gameId
        session = fixture.session
        teamId = (await teamCreate(session, gameId)).teamId
        redis = createTestRedisClient()
        team = await redis.hgetall(redisKeys.team(gameId, teamId))
        playerId = (
          await playerClaim(session, gameId, TEST_FIXTURES.player.name)
        ).playerId
        await session.post(teamPlayersPath(gameId, teamId))
        revisionBeforeLeave = (await gameRead(session, gameId)).game.revision
        const response = await session.delete(teamPlayersPath(gameId, teamId))
        scenario = await captureGameMutation(session, gameId, response)
      })

      test.afterEach(async () => {
        await redis.quit()
        await session?.dispose()
      })

      test("returns the player to the unassigned roster", () => {
        expect(scenario.responseStatus).toBe(200)
        expect(scenario.responseBody).toMatchObject({
          playerId,
          teamId: null,
          ready: false,
        })
        expect(scenario.gameState.players).toEqual([
          { playerId, name: TEST_FIXTURES.player.name, teamId: null },
        ])
        expect(scenario.gameState.lobby.readinessByPlayerId[playerId]).toBe(
          false
        )
        expect(scenario.gameState).toMatchObject({
          game: { revision: revisionBeforeLeave + 1 },
        })
      })

      test("deletes the empty team and releases its reservations", async () => {
        expect(scenario.responseStatus).toBe(200)
        expect(scenario.gameState).toMatchObject({ teams: [] })
        expect(await redis.exists(redisKeys.team(gameId, teamId))).toBe(0)
        expect(await redis.exists(redisKeys.teamPlayers(gameId, teamId))).toBe(
          0
        )
        expect(await redis.sismember(redisKeys.teams(gameId), teamId)).toBe(0)
        expect(
          await redis.sismember(
            redisKeys.teamNames(gameId),
            team.normalized_name!
          )
        ).toBe(0)
        expect(
          await redis.sismember(
            redisKeys.teamColors(gameId),
            team.color!.toLowerCase()
          )
        ).toBe(0)
      })

      test("preserves the player's claim after leaving", async () => {
        const player = await redis.hgetall(
          redisKeys.gamePlayer(gameId, playerId)
        )
        expect(player).toMatchObject({
          name: TEST_FIXTURES.player.name,
          ready: "0",
        })
        expect(player).not.toHaveProperty("team_id")
        expect(await redis.sismember(redisKeys.players(gameId), playerId)).toBe(
          1
        )
        expect(
          await redis.sismember(
            redisKeys.playerNames(gameId),
            player.normalized_name!
          )
        ).toBe(1)
      })
    })

    test.describe("when the team name reservation is missing", () => {
      let session: APIRequestContext | undefined
      let redis: ReturnType<typeof createTestRedisClient>
      let gameId: string
      let teamId: string
      let playerId: string
      let teamBefore: Record<string, string>
      let playerBefore: Record<string, string>
      let revisionBefore: string | null
      let scenario: { status: number; body: unknown }

      test.beforeEach(async ({ playwright }) => {
        const fixture = await gameSessionCreate(playwright)
        gameId = fixture.gameId
        session = fixture.session
        teamId = (await teamCreate(session, gameId)).teamId
        playerId = (
          await playerClaim(session, gameId, TEST_FIXTURES.player.name)
        ).playerId
        redis = createTestRedisClient()
        await session.post(teamPlayersPath(gameId, teamId))
        teamBefore = await redis.hgetall(redisKeys.team(gameId, teamId))
        playerBefore = await redis.hgetall(
          redisKeys.gamePlayer(gameId, playerId)
        )
        revisionBefore = await redis.hget(redisKeys.game(gameId), "revision")
        await redis.srem(
          redisKeys.teamNames(gameId),
          teamBefore.normalized_name!
        )
        scenario = await captureResponse(
          await session.delete(teamPlayersPath(gameId, teamId))
        )
      })

      test.afterEach(async () => {
        await redis.quit()
        await session?.dispose()
      })

      test("rejects leaving without partially deleting the solo team", async () => {
        expect(scenario.status).toBe(500)
        expect(scenario.body).toMatchObject({
          error: ApiErrorCode.INTERNAL_SERVER_ERROR,
        })
        expect(
          await redis.hgetall(redisKeys.gamePlayer(gameId, playerId))
        ).toEqual(playerBefore)
        expect(await redis.hgetall(redisKeys.team(gameId, teamId))).toEqual(
          teamBefore
        )
        expect(
          await redis.smembers(redisKeys.teamPlayers(gameId, teamId))
        ).toEqual([playerId])
        expect(await redis.sismember(redisKeys.teams(gameId), teamId)).toBe(1)
        expect(
          await redis.sismember(
            redisKeys.teamNames(gameId),
            teamBefore.normalized_name!
          )
        ).toBe(0)
        expect(
          await redis.sismember(
            redisKeys.teamColors(gameId),
            teamBefore.color!.toLowerCase()
          )
        ).toBe(1)
        expect(await redis.hget(redisKeys.game(gameId), "revision")).toBe(
          revisionBefore
        )
      })
    })

    test.describe("when another team member remains", () => {
      let session: APIRequestContext | undefined
      let remainingSession: APIRequestContext | undefined
      let redis: ReturnType<typeof createTestRedisClient>
      let gameId: string
      let teamId: string
      let playerId: string
      let remainingPlayerId: string
      let team: Record<string, string>
      let revisionBeforeLeave: number

      test.beforeEach(async ({ playwright }) => {
        const fixture = await gameSessionCreate(playwright)
        gameId = fixture.gameId
        session = fixture.session
        remainingSession = await createPlayerApiContext(playwright, session)
        teamId = (await teamCreate(session, gameId)).teamId
        redis = createTestRedisClient()
        team = await redis.hgetall(redisKeys.team(gameId, teamId))
        playerId = (
          await playerClaim(session, gameId, TEST_FIXTURES.player.name)
        ).playerId
        remainingPlayerId = (await playerClaim(remainingSession, gameId, "Bob"))
          .playerId
        expect(
          (await session.post(teamPlayersPath(gameId, teamId))).status()
        ).toBe(200)
        expect(
          (
            await remainingSession.post(teamPlayersPath(gameId, teamId))
          ).status()
        ).toBe(200)
        revisionBeforeLeave = (await gameRead(session, gameId)).game.revision
      })

      test.afterEach(async () => {
        await redis.quit()
        await remainingSession?.dispose()
        await session?.dispose()
      })

      test("keeps the team and its name and color reservations", async () => {
        const response = await session!.delete(teamPlayersPath(gameId, teamId))

        expect(response.status()).toBe(200)
        expect(await response.json()).toMatchObject({
          playerId,
          teamId: null,
          ready: false,
        })
        const state = await gameRead(session!, gameId)
        expect(state.game.revision).toBe(revisionBeforeLeave + 1)
        expect(state.teams).toMatchObject([{ teamId }])
        expect(state.players).toContainEqual(
          expect.objectContaining({
            playerId: remainingPlayerId,
            teamId,
          })
        )
        expect(await redis.exists(redisKeys.team(gameId, teamId))).toBe(1)
        expect(await redis.sismember(redisKeys.teams(gameId), teamId)).toBe(1)
        expect(
          await redis.sismember(
            redisKeys.teamNames(gameId),
            team.normalized_name!
          )
        ).toBe(1)
        expect(
          await redis.sismember(
            redisKeys.teamColors(gameId),
            team.color!.toLowerCase()
          )
        ).toBe(1)
      })
    })

    test.describe("when a solo team has a legacy Unicode name", () => {
      let session: APIRequestContext | undefined
      let redis: ReturnType<typeof createTestRedisClient>
      let gameId: string
      let teamId: string
      let playerId: string
      let teamColor: string
      let responseStatus: number

      test.beforeEach(async ({ playwright }) => {
        const fixture = await gameSessionCreate(playwright)
        gameId = fixture.gameId
        session = fixture.session
        teamId = (await teamCreate(session, gameId)).teamId
        redis = createTestRedisClient()
        playerId = (
          await playerClaim(session, gameId, TEST_FIXTURES.player.name)
        ).playerId
        expect(
          (await session.post(teamPlayersPath(gameId, teamId))).status()
        ).toBe(200)

        const teamKey = redisKeys.team(gameId, teamId)
        const oldNormalizedName = await redis.hget(teamKey, "normalized_name")
        teamColor = (await redis.hget(teamKey, "color"))!
        await redis.hset(teamKey, "name", "NORTH\u00a0STAR")
        await redis.hdel(teamKey, "normalized_name")
        await redis.srem(redisKeys.teamNames(gameId), oldNormalizedName!)
        await redis.sadd(redisKeys.teamNames(gameId), "north star")

        const response = await session.delete(teamPlayersPath(gameId, teamId))
        responseStatus = response.status()
      })

      test.afterEach(async () => {
        await redis.quit()
        await session?.dispose()
      })

      test("deletes the team and releases the canonical name reservation", async () => {
        expect(responseStatus).toBe(200)
        expect(await redis.exists(redisKeys.team(gameId, teamId))).toBe(0)
        expect(await redis.exists(redisKeys.teamPlayers(gameId, teamId))).toBe(
          0
        )
        expect(await redis.sismember(redisKeys.teams(gameId), teamId)).toBe(0)
        expect(
          await redis.sismember(redisKeys.teamNames(gameId), "north star")
        ).toBe(0)
        expect(
          await redis.sismember(
            redisKeys.teamColors(gameId),
            teamColor.toLowerCase()
          )
        ).toBe(0)
      })

      test("preserves the player's claim after legacy team cleanup", async () => {
        const player = await redis.hgetall(
          redisKeys.gamePlayer(gameId, playerId)
        )
        expect(player).toMatchObject({
          name: TEST_FIXTURES.player.name,
          ready: "0",
        })
        expect(player).not.toHaveProperty("team_id")
        expect(await redis.sismember(redisKeys.players(gameId), playerId)).toBe(
          1
        )
        expect(
          await redis.sismember(
            redisKeys.playerNames(gameId),
            player.normalized_name!
          )
        ).toBe(1)
      })
    })

    test.describe("when the stored revision is invalid", () => {
      let session: APIRequestContext | undefined
      let redis: ReturnType<typeof createTestRedisClient>
      let gameId: string
      let teamId: string
      let playerId: string
      let playerBefore: Record<string, string>
      let scenario: { status: number; body: unknown }
      let teamMembers: string[]

      test.beforeEach(async ({ playwright }) => {
        const fixture = await gameSessionCreate(playwright)
        gameId = fixture.gameId
        session = fixture.session
        teamId = (await teamCreate(session, gameId)).teamId
        playerId = (
          await playerClaim(session, gameId, TEST_FIXTURES.player.name)
        ).playerId
        await session.post(teamPlayersPath(gameId, teamId))
        redis = createTestRedisClient()
        playerBefore = await redis.hgetall(
          redisKeys.gamePlayer(gameId, playerId)
        )
        teamMembers = await redis.smembers(
          redisKeys.teamPlayers(gameId, teamId)
        )
        await setInvalidRevision(gameId, redis)
        scenario = await captureResponse(
          await session.delete(teamPlayersPath(gameId, teamId))
        )
      })

      test.afterEach(async () => {
        await redis.quit()
        await session?.dispose()
      })

      test("keeps the player assigned and ready state unchanged", async () => {
        expect(scenario.status).toBe(500)
        expect(scenario.body).toMatchObject({
          error: ApiErrorCode.INTERNAL_SERVER_ERROR,
        })
        expect(
          await redis.hgetall(redisKeys.gamePlayer(gameId, playerId))
        ).toEqual(playerBefore)
        expect(
          await redis.smembers(redisKeys.teamPlayers(gameId, teamId))
        ).toEqual(teamMembers)
      })
    })
  })

  test.describe("DELETE /api/v1/games/:gameId/teams/:teamId", () => {
    test.describe("when a team with claimed players is deleted", () => {
      let session: APIRequestContext | undefined
      let playerSessions: APIRequestContext[] = []
      let gameId: string
      let scenario: {
        responseStatus: number
        responseBody: unknown
        gameState: unknown
      }

      test.beforeEach(async ({ playwright }) => {
        const fixture = await gameSessionCreate(playwright)
        gameId = fixture.gameId
        session = fixture.session
        const { teamId } = await teamCreate(session, gameId)
        playerSessions = await Promise.all([
          createPlayerApiContext(playwright, session),
          createPlayerApiContext(playwright, session),
        ])
        await playerClaim(playerSessions[0]!, gameId, "Alice")
        await playerClaim(playerSessions[1]!, gameId, "Bob")
        await playerSessions[0]!.post(teamPlayersPath(gameId, teamId))
        await playerSessions[1]!.post(teamPlayersPath(gameId, teamId))
        const response = await session.delete(teamPath(gameId, teamId))
        scenario = await captureGameMutation(session, gameId, response)
      })

      test.afterEach(async () => {
        await Promise.all(
          playerSessions.map((playerSession) => playerSession.dispose())
        )
        await session?.dispose()
      })

      test("returns the players to the lobby as unassigned", () => {
        expect(scenario.responseStatus).toBe(200)
        expect(scenario.gameState).toMatchObject({
          teams: [],
          players: expect.arrayContaining([
            expect.objectContaining({ name: "Alice", teamId: null }),
            expect.objectContaining({ name: "Bob", teamId: null }),
          ]),
        })
      })
    })

    test.describe("when the stored revision is invalid", () => {
      let session: APIRequestContext | undefined
      let redis: ReturnType<typeof createTestRedisClient>
      let gameId: string
      let teamId: string
      let playerId: string
      let teamBefore: Record<string, string>
      let playerBefore: Record<string, string>
      let scenario: { status: number; body: unknown }

      test.beforeEach(async ({ playwright }) => {
        const fixture = await gameSessionCreate(playwright)
        gameId = fixture.gameId
        session = fixture.session
        teamId = (await teamCreate(session, gameId)).teamId
        playerId = (
          await playerClaim(session, gameId, TEST_FIXTURES.player.name)
        ).playerId
        await session.post(teamPlayersPath(gameId, teamId))
        redis = createTestRedisClient()
        teamBefore = await redis.hgetall(redisKeys.team(gameId, teamId))
        playerBefore = await redis.hgetall(
          redisKeys.gamePlayer(gameId, playerId)
        )
        await setInvalidRevision(gameId, redis)
        scenario = await captureResponse(
          await session.delete(teamPath(gameId, teamId))
        )
      })

      test.afterEach(async () => {
        await redis.quit()
        await session?.dispose()
      })

      test("leaves the team and its player assignment unchanged", async () => {
        expect(scenario.status).toBe(500)
        expect(scenario.body).toMatchObject({
          error: ApiErrorCode.INTERNAL_SERVER_ERROR,
        })
        expect(await redis.hgetall(redisKeys.team(gameId, teamId))).toEqual(
          teamBefore
        )
        expect(
          await redis.hgetall(redisKeys.gamePlayer(gameId, playerId))
        ).toEqual(playerBefore)
        expect(await redis.sismember(redisKeys.teams(gameId), teamId)).toBe(1)
      })
    })
  })

  test.describe("POST /api/v1/games/:gameId/players/ready", () => {
    test.describe("when a claimed player marks themselves ready", () => {
      let session: APIRequestContext | undefined
      let gameId: string
      let teamId: string
      let playerId: string
      let scenario: {
        responseStatus: number
        responseBody: unknown
        gameState: GameReadResponse
      }

      test.beforeEach(async ({ playwright }) => {
        const fixture = await gameSessionCreate(playwright)
        gameId = fixture.gameId
        session = fixture.session
        teamId = (await teamCreate(session, gameId)).teamId
        playerId = (
          await playerClaim(session, gameId, TEST_FIXTURES.player.name)
        ).playerId
        await session.post(teamPlayersPath(gameId, teamId))
        const response = await session.post(readyPath(gameId))
        scenario = await captureGameMutation(session, gameId, response)
      })

      test.afterEach(async () => {
        await session?.dispose()
      })

      test("persists the ready state", () => {
        expect(scenario.responseStatus).toBe(200)
        expect(scenario.responseBody).toMatchObject({ ready: true })
        expect(scenario.gameState).toMatchObject({
          players: [
            {
              playerId,
              name: TEST_FIXTURES.player.name,
              teamId,
            },
          ],
          lobby: { readinessByPlayerId: { [playerId]: true } },
        })
      })
    })

    test.describe("when the caller has no player claim", () => {
      let session: APIRequestContext | undefined
      let playerSession: APIRequestContext | undefined
      let scenario: { status: number; body: unknown }

      test.beforeEach(async ({ playwright }) => {
        const fixture = await gameSessionCreate(playwright)
        session = fixture.session
        playerSession = await createPlayerApiContext(playwright, session)
        scenario = await captureResponse(
          await playerSession.post(readyPath(fixture.gameId))
        )
      })

      test.afterEach(async () => {
        await playerSession?.dispose()
        await session?.dispose()
      })

      test("rejects the request", () => {
        expect(scenario.status).toBe(401)
        expect(scenario.body).toMatchObject({
          error: ApiErrorCode.UNAUTHORIZED,
        })
      })
    })

    test.describe("when the stored revision is invalid", () => {
      let session: APIRequestContext | undefined
      let redis: ReturnType<typeof createTestRedisClient>
      let gameId: string
      let playerId: string
      let playerBefore: Record<string, string>
      let scenario: { status: number; body: unknown }

      test.beforeEach(async ({ playwright }) => {
        const fixture = await gameSessionCreate(playwright)
        gameId = fixture.gameId
        session = fixture.session
        const teamId = (await teamCreate(session, gameId)).teamId
        playerId = (
          await playerClaim(session, gameId, TEST_FIXTURES.player.name)
        ).playerId
        await session.post(teamPlayersPath(gameId, teamId))
        redis = createTestRedisClient()
        playerBefore = await redis.hgetall(
          redisKeys.gamePlayer(gameId, playerId)
        )
        await setInvalidRevision(gameId, redis)
        scenario = await captureResponse(await session.post(readyPath(gameId)))
      })

      test.afterEach(async () => {
        await redis.quit()
        await session?.dispose()
      })

      test("does not partially change the player's ready state", async () => {
        expect(scenario.status).toBe(500)
        expect(scenario.body).toMatchObject({
          error: ApiErrorCode.INTERNAL_SERVER_ERROR,
        })
        expect(
          await redis.hgetall(redisKeys.gamePlayer(gameId, playerId))
        ).toEqual(playerBefore)
      })
    })
  })

  test.describe("DELETE /api/v1/games/:gameId/players/ready", () => {
    test.describe("when a ready player becomes not ready", () => {
      let session: APIRequestContext | undefined
      let gameId: string
      let teamId: string
      let playerId: string
      let scenario: {
        responseStatus: number
        responseBody: unknown
        gameState: GameReadResponse
      }

      test.beforeEach(async ({ playwright }) => {
        const fixture = await gameSessionCreate(playwright)
        gameId = fixture.gameId
        session = fixture.session
        teamId = (await teamCreate(session, gameId)).teamId
        playerId = (
          await playerClaim(session, gameId, TEST_FIXTURES.player.name)
        ).playerId
        await session.post(teamPlayersPath(gameId, teamId))
        await session.post(readyPath(gameId))
        const response = await session.delete(readyPath(gameId))
        scenario = await captureGameMutation(session, gameId, response)
      })

      test.afterEach(async () => {
        await session?.dispose()
      })

      test("persists the not-ready state", () => {
        expect(scenario.responseStatus).toBe(200)
        expect(scenario.responseBody).toMatchObject({ ready: false })
        expect(scenario.gameState).toMatchObject({
          players: [
            {
              playerId,
              name: TEST_FIXTURES.player.name,
              teamId,
            },
          ],
          lobby: { readinessByPlayerId: { [playerId]: false } },
        })
      })
    })
  })

  test.describe("DELETE /api/v1/games/:gameId/players", () => {
    test.describe("when the caller has a player claim", () => {
      let session: APIRequestContext | undefined
      let gameId: string
      let scenario: {
        responseStatus: number
        responseBody: unknown
        gameState: unknown
      }

      test.beforeEach(async ({ playwright }) => {
        const fixture = await gameSessionCreate(playwright)
        gameId = fixture.gameId
        session = fixture.session
        await playerClaim(session, gameId, TEST_FIXTURES.player.name)
        const response = await session.delete(playersPath(gameId))
        scenario = await captureGameMutation(session, gameId, response)
      })

      test.afterEach(async () => {
        await session?.dispose()
      })

      test("removes the claim and releases the recipient name", async () => {
        expect(scenario.responseStatus).toBe(200)
        expect(scenario.responseBody).toMatchObject({
          message: "Player removed",
        })
        expect(scenario.gameState).toMatchObject({
          players: [],
          teams: [],
        })
        const retry = await requireGameSession(session).post(
          playersPath(gameId),
          { data: TEST_FIXTURES.player }
        )
        expect(retry.status()).toBe(201)
      })
    })

    test.describe("when the caller has no player claim", () => {
      let session: APIRequestContext | undefined
      let scenario: { status: number; body: unknown }

      test.beforeEach(async ({ playwright }) => {
        const fixture = await gameSessionCreate(playwright)
        session = fixture.session
        const playerSession = await createPlayerApiContext(playwright, session)
        scenario = await captureResponse(
          await playerSession.delete(playersPath(fixture.gameId))
        )
        await playerSession.dispose()
      })

      test.afterEach(async () => {
        await session?.dispose()
      })

      test("rejects the request", () => {
        expect(scenario.status).toBe(401)
        expect(scenario.body).toMatchObject({
          error: ApiErrorCode.UNAUTHORIZED,
        })
      })
    })

    test.describe("when the stored revision is invalid", () => {
      let session: APIRequestContext | undefined
      let redis: ReturnType<typeof createTestRedisClient>
      let gameId: string
      let playerId: string
      let playerBefore: Record<string, string>
      let playerIdsBefore: string[]
      let playerNamesBefore: string[]
      let scenario: { status: number; body: unknown }

      test.beforeEach(async ({ playwright }) => {
        const fixture = await gameSessionCreate(playwright)
        gameId = fixture.gameId
        session = fixture.session
        playerId = (
          await playerClaim(session, gameId, TEST_FIXTURES.player.name)
        ).playerId
        redis = createTestRedisClient()
        playerBefore = await redis.hgetall(
          redisKeys.gamePlayer(gameId, playerId)
        )
        playerIdsBefore = await redis.smembers(redisKeys.players(gameId))
        playerNamesBefore = await redis.smembers(redisKeys.playerNames(gameId))
        await setInvalidRevision(gameId, redis)
        scenario = await captureResponse(
          await session.delete(playersPath(gameId))
        )
      })

      test.afterEach(async () => {
        await redis.quit()
        await session?.dispose()
      })

      test("keeps the player claim and name reservation unchanged", async () => {
        expect(scenario.status).toBe(500)
        expect(scenario.body).toMatchObject({
          error: ApiErrorCode.INTERNAL_SERVER_ERROR,
        })
        expect(
          await redis.hgetall(redisKeys.gamePlayer(gameId, playerId))
        ).toEqual(playerBefore)
        expect(await redis.smembers(redisKeys.players(gameId))).toEqual(
          playerIdsBefore
        )
        expect(await redis.smembers(redisKeys.playerNames(gameId))).toEqual(
          playerNamesBefore
        )
      })
    })

    test.describe("when a pending vote key has the wrong Redis type", () => {
      let session: APIRequestContext | undefined
      let redis: ReturnType<typeof createTestRedisClient> | undefined
      let gameId: string
      let playerId: string
      let playerBefore: Record<string, string>
      let playerIdsBefore: string[]
      let playerNamesBefore: string[]
      let scenario: { status: number; body: unknown }

      test.beforeEach(async ({ playwright }) => {
        const fixture = await gameSessionCreate(
          playwright,
          GAME_WITH_FOUR_PLAYERS
        )
        gameId = fixture.gameId
        session = fixture.session
        playerId = (
          await playerClaim(session, gameId, TEST_FIXTURES.player.name)
        ).playerId
        redis = createTestRedisClient()
        playerBefore = await redis.hgetall(
          redisKeys.gamePlayer(gameId, playerId)
        )
        playerIdsBefore = await redis.smembers(redisKeys.players(gameId))
        playerNamesBefore = await redis.smembers(redisKeys.playerNames(gameId))
        await redis.set(
          redisKeys.removePlayerVote(gameId, playerId),
          TEST_FIXTURES.redis.wrongTypeValue
        )
        scenario = await captureResponse(
          await session.delete(playersPath(gameId))
        )
      })

      test.afterEach(async () => {
        await redis?.quit()
        await session?.dispose()
      })

      test("keeps the player claim and name reservation unchanged", async () => {
        const client = redis
        expect(client).toBeDefined()
        expect(scenario.status).toBe(500)
        expect(scenario.body).toMatchObject({
          error: ApiErrorCode.INTERNAL_SERVER_ERROR,
        })
        expect(
          await client!.hgetall(redisKeys.gamePlayer(gameId, playerId))
        ).toEqual(playerBefore)
        expect(await client!.smembers(redisKeys.players(gameId))).toEqual(
          playerIdsBefore
        )
        expect(await client!.smembers(redisKeys.playerNames(gameId))).toEqual(
          playerNamesBefore
        )
        expect(
          await client!.get(redisKeys.removePlayerVote(gameId, playerId))
        ).toBe(TEST_FIXTURES.redis.wrongTypeValue)
      })
    })
  })

  test.describe("POST /api/v1/games/:gameId/players/:playerId/remove-vote", () => {
    test.describe("when another player requests a player's removal", () => {
      let session: APIRequestContext | undefined
      let playerSessions: APIRequestContext[] = []
      let gameId: string
      let targetPlayerId: string
      let scenario: { status: number; body: unknown }

      test.beforeEach(async ({ playwright }) => {
        const fixture = await gameSessionCreate(
          playwright,
          GAME_WITH_FOUR_PLAYERS
        )
        gameId = fixture.gameId
        session = fixture.session
        playerSessions = await Promise.all(
          Array.from({ length: 4 }, () =>
            createPlayerApiContext(playwright, fixture.session)
          )
        )
        targetPlayerId = (
          await playerClaim(playerSessions[0]!, gameId, "Alice")
        ).playerId
        await playerClaim(playerSessions[1]!, gameId, "Bob")
        await playerClaim(playerSessions[2]!, gameId, "Cara")
        await playerClaim(playerSessions[3]!, gameId, "Dan")
        const response = await playerSessions[1]!.post(
          removeVotePath(gameId, targetPlayerId)
        )
        scenario = await captureResponse(response)
      })

      test.afterEach(async () => {
        await Promise.all(
          playerSessions.map((playerSession) => playerSession.dispose())
        )
        await session?.dispose()
      })

      test("records the request without removing the player before a vote", () => {
        expect(scenario.status).toBe(200)
        expect(scenario.body).toMatchObject({
          approvals: 1,
          requiredApprovals: 3,
          pending: true,
        })
      })
    })

    test.describe("when the caller has no player identity", () => {
      let session: APIRequestContext | undefined
      let targetSession: APIRequestContext | undefined
      let anonymousSession: APIRequestContext | undefined
      let gameId: string
      let targetPlayerId: string
      let scenario: { status: number; body: unknown }

      test.beforeEach(async ({ playwright }) => {
        const fixture = await gameSessionCreate(
          playwright,
          GAME_WITH_THREE_PLAYERS
        )
        gameId = fixture.gameId
        session = fixture.session
        ;[targetSession, anonymousSession] = await Promise.all([
          createPlayerApiContext(playwright, session),
          createPlayerApiContext(playwright, session),
        ])
        targetPlayerId = (await playerClaim(targetSession, gameId, "Bob"))
          .playerId
        scenario = await captureResponse(
          await anonymousSession.post(removeVotePath(gameId, targetPlayerId))
        )
      })

      test.afterEach(async () => {
        await anonymousSession?.dispose()
        await targetSession?.dispose()
        await session?.dispose()
      })

      test("rejects the removal request", () => {
        expect(scenario.status).toBe(401)
        expect(scenario.body).toMatchObject({
          error: ApiErrorCode.UNAUTHORIZED,
        })
      })
    })

    test.describe("when the stored revision is invalid", () => {
      let roomSession: APIRequestContext | undefined
      let playerSessions: APIRequestContext[] = []
      let redis: ReturnType<typeof createTestRedisClient>
      let gameId: string
      let targetPlayerId: string
      let scenario: { status: number; body: unknown }

      test.beforeEach(async ({ playwright }) => {
        const fixture = await gameSessionCreate(
          playwright,
          GAME_WITH_THREE_PLAYERS
        )
        gameId = fixture.gameId
        roomSession = fixture.session
        playerSessions = await Promise.all(
          Array.from({ length: 3 }, () =>
            createPlayerApiContext(playwright, fixture.session)
          )
        )
        targetPlayerId = (
          await playerClaim(playerSessions[0]!, gameId, "Alice")
        ).playerId
        await playerClaim(playerSessions[1]!, gameId, "Bob")
        await playerClaim(playerSessions[2]!, gameId, "Cara")
        redis = createTestRedisClient()
        await setInvalidRevision(gameId, redis)
        scenario = await captureResponse(
          await playerSessions[1]!.post(removeVotePath(gameId, targetPlayerId))
        )
      })

      test.afterEach(async () => {
        await redis.quit()
        await Promise.all(
          playerSessions.map((playerSession) => playerSession.dispose())
        )
        await roomSession?.dispose()
      })

      test("does not create a partial removal vote", async () => {
        expect(scenario.status).toBe(500)
        expect(scenario.body).toMatchObject({
          error: ApiErrorCode.INTERNAL_SERVER_ERROR,
        })
        expect(
          await redis.exists(redisKeys.removePlayerVote(gameId, targetPlayerId))
        ).toBe(0)
        expect(
          await redis.exists(
            redisKeys.removePlayerVoteApprovals(gameId, targetPlayerId)
          )
        ).toBe(0)
      })
    })

    test.describe("when the pending vote approvals key has the wrong Redis type", () => {
      let roomSession: APIRequestContext | undefined
      let playerSessions: APIRequestContext[] = []
      let redis: ReturnType<typeof createTestRedisClient>
      let gameId: string
      let targetPlayerId: string
      let approvalsKey: string
      let scenario: { status: number; body: unknown }

      test.beforeEach(async ({ playwright }) => {
        const fixture = await gameSessionCreate(
          playwright,
          GAME_WITH_FOUR_PLAYERS
        )
        gameId = fixture.gameId
        roomSession = fixture.session
        playerSessions = await Promise.all(
          Array.from({ length: 4 }, () =>
            createPlayerApiContext(playwright, fixture.session)
          )
        )
        targetPlayerId = (
          await playerClaim(playerSessions[0]!, gameId, "Alice")
        ).playerId
        await playerClaim(playerSessions[1]!, gameId, "Bob")
        await playerClaim(playerSessions[2]!, gameId, "Cara")
        await playerClaim(playerSessions[3]!, gameId, "Dan")
        approvalsKey = redisKeys.removePlayerVoteApprovals(
          gameId,
          targetPlayerId
        )
        expect(
          (
            await playerSessions[1]!.post(
              removeVotePath(gameId, targetPlayerId)
            )
          ).status()
        ).toBe(200)
        redis = createTestRedisClient()
        await redis.del(approvalsKey)
        await redis.set(approvalsKey, TEST_FIXTURES.redis.wrongTypeValue)
        scenario = await captureResponse(
          await playerSessions[2]!.post(removeVotePath(gameId, targetPlayerId))
        )
      })

      test.afterEach(async () => {
        await redis.quit()
        await Promise.all(
          playerSessions.map((playerSession) => playerSession.dispose())
        )
        await roomSession?.dispose()
      })

      test("does not add an approval to malformed vote state", async () => {
        expect(scenario.status).toBe(500)
        expect(scenario.body).toMatchObject({
          error: ApiErrorCode.INTERNAL_SERVER_ERROR,
        })
        expect(
          await redis.hgetall(
            redisKeys.removePlayerVote(gameId, targetPlayerId)
          )
        ).toEqual({ target_player_id: targetPlayerId })
        expect(await redis.get(approvalsKey)).toBe(
          TEST_FIXTURES.redis.wrongTypeValue
        )
      })
    })
  })

  test.describe("DELETE /api/v1/games/:gameId/players/:playerId/remove-vote", () => {
    test.describe("when the caller withdraws their removal vote", () => {
      let session: APIRequestContext | undefined
      let playerSessions: APIRequestContext[] = []
      let gameId: string
      let targetPlayerId: string
      let scenario: { status: number; body: unknown }

      test.beforeEach(async ({ playwright }) => {
        const fixture = await gameSessionCreate(
          playwright,
          GAME_WITH_FOUR_PLAYERS
        )
        gameId = fixture.gameId
        session = fixture.session
        playerSessions = await Promise.all(
          Array.from({ length: 4 }, () =>
            createPlayerApiContext(playwright, fixture.session)
          )
        )
        targetPlayerId = (
          await playerClaim(playerSessions[0]!, gameId, "Alice")
        ).playerId
        await playerClaim(playerSessions[1]!, gameId, "Bob")
        await playerClaim(playerSessions[2]!, gameId, "Cara")
        await playerClaim(playerSessions[3]!, gameId, "Dan")
        await playerSessions[1]!.post(removeVotePath(gameId, targetPlayerId))
        const response = await playerSessions[1]!.delete(
          removeVotePath(gameId, targetPlayerId)
        )
        scenario = await captureResponse(response)
      })

      test.afterEach(async () => {
        await Promise.all(
          playerSessions.map((playerSession) => playerSession.dispose())
        )
        await session?.dispose()
      })

      test("clears the pending request when its only vote is withdrawn", () => {
        expect(scenario.status).toBe(200)
        expect(scenario.body).toMatchObject({
          pending: false,
        })
      })

      test.describe("when the pending vote approvals key has the wrong Redis type", () => {
        let session: APIRequestContext | undefined
        let playerSessions: APIRequestContext[] = []
        let redis: ReturnType<typeof createTestRedisClient>
        let gameId: string
        let targetPlayerId: string
        let voteKey: string
        let approvalsKey: string
        let scenario: { status: number; body: unknown }

        test.beforeEach(async ({ playwright }) => {
          const fixture = await gameSessionCreate(
            playwright,
            GAME_WITH_FOUR_PLAYERS
          )
          gameId = fixture.gameId
          session = fixture.session
          playerSessions = await Promise.all(
            Array.from({ length: 4 }, () =>
              createPlayerApiContext(playwright, fixture.session)
            )
          )
          targetPlayerId = (
            await playerClaim(playerSessions[0]!, gameId, "Alice")
          ).playerId
          await playerClaim(playerSessions[1]!, gameId, "Bob")
          await playerClaim(playerSessions[2]!, gameId, "Cara")
          await playerClaim(playerSessions[3]!, gameId, "Dan")
          voteKey = redisKeys.removePlayerVote(gameId, targetPlayerId)
          approvalsKey = redisKeys.removePlayerVoteApprovals(
            gameId,
            targetPlayerId
          )
          expect(
            (
              await playerSessions[1]!.post(
                removeVotePath(gameId, targetPlayerId)
              )
            ).status()
          ).toBe(200)
          redis = createTestRedisClient()
          await redis.del(approvalsKey)
          await redis.set(approvalsKey, TEST_FIXTURES.redis.wrongTypeValue)
          scenario = await captureResponse(
            await playerSessions[1]!.delete(
              removeVotePath(gameId, targetPlayerId)
            )
          )
        })

        test.afterEach(async () => {
          await redis.quit()
          await Promise.all(
            playerSessions.map((playerSession) => playerSession.dispose())
          )
          await session?.dispose()
        })

        test("keeps the pending vote unchanged", async () => {
          expect(scenario.status).toBe(500)
          expect(scenario.body).toMatchObject({
            error: ApiErrorCode.INTERNAL_SERVER_ERROR,
          })
          expect(await redis.hgetall(voteKey)).toEqual({
            target_player_id: targetPlayerId,
          })
          expect(await redis.get(approvalsKey)).toBe(
            TEST_FIXTURES.redis.wrongTypeValue
          )
        })
      })
    })
  })
})
