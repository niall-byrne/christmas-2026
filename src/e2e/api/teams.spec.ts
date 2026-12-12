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
import {
  createTestRedisClient,
  deleteGameRecord,
  subscribeToGameStateEvents,
} from "@/e2e/resources/redis"
import { TEST_FIXTURES } from "@/e2e/resources/fixtures"
import { teamCreate } from "@/e2e/resources/teams"
import { redisKeys } from "@/game/api/redis/redisKeys"
import { GameEventType } from "@/contracts/game/api/data"

const MISSING_ENTITY_ID = "000000000000000000000000"

function playersOnTeam(snapshot: GameReadResponse, teamId: string) {
  return snapshot.players.filter((player) => player.teamId === teamId)
}

test.describe("Team endpoints", () => {
  test.describe("POST /api/v1/games/:gameId/teams", () => {
    test.describe("requests without a valid game session", () => {
      let session: APIRequestContext | undefined
      let unauthenticated: APIRequestContext | undefined
      let scenario: { status: number; body: unknown }

      test.beforeEach(async ({ playwright }) => {
        const fixture = await gameSessionCreate(playwright)
        session = fixture.session
        unauthenticated = await createApiContext(playwright)
        scenario = await captureResponse(
          await sendRequest(
            unauthenticated,
            `/api/v1/games/${fixture.gameId}/teams`,
            "post",
            TEST_FIXTURES.team
          )
        )
      })

      test.afterEach(async () => {
        await session?.dispose()
        await unauthenticated?.dispose()
      })

      test("returns 401", () => {
        expect(scenario.status).toBe(401)
        expect(scenario.body).toMatchObject({
          error: ApiErrorCode.UNAUTHORIZED,
        })
      })
    })

    test.describe("requests without a player identity", () => {
      let session: APIRequestContext | undefined
      let gameId: string
      let scenario: { status: number; body: unknown }

      test.beforeEach(async ({ playwright }) => {
        const fixture = await gameSessionCreate(playwright)
        session = fixture.session
        gameId = fixture.gameId
        scenario = await captureResponse(
          await session.post(`/api/v1/games/${gameId}/teams`, {
            data: TEST_FIXTURES.team,
          })
        )
      })

      test.afterEach(async () => {
        await session?.dispose()
      })

      test("returns unauthorized", () => {
        expect(scenario.status).toBe(401)
        expect(scenario.body).toMatchObject({
          error: ApiErrorCode.UNAUTHORIZED,
        })
      })
    })

    test.describe("requests with a removed player identity", () => {
      let session: APIRequestContext | undefined
      let gameId: string
      let before: Awaited<ReturnType<typeof gameRead>>
      let responseStatus: number
      let responseBody: unknown

      test.beforeEach(async ({ playwright }) => {
        const fixture = await gameSessionCreate(playwright)
        session = fixture.session
        gameId = fixture.gameId
        const claim = await session.post(`/api/v1/games/${gameId}/players`, {
          data: TEST_FIXTURES.player,
        })
        expect(claim.status()).toBe(201)
        const removal = await session.delete(`/api/v1/games/${gameId}/players`)
        expect(removal.status()).toBe(200)
        before = await gameRead(session, gameId)
        const response = await session.post(`/api/v1/games/${gameId}/teams`, {
          data: TEST_FIXTURES.team,
        })
        responseStatus = response.status()
        responseBody = await response.json()
      })

      test.afterEach(async () => {
        await session?.dispose()
      })

      test("rejects team creation without changing game state", async () => {
        expect(responseStatus).toBe(401)
        expect(responseBody).toMatchObject({
          error: ApiErrorCode.UNAUTHORIZED,
        })
        expect(await gameRead(requireGameSession(session), gameId)).toEqual(
          before
        )
      })
    })

    test.describe("requests with an invalid player identity", () => {
      let session: APIRequestContext | undefined
      let gameId: string
      let before: Awaited<ReturnType<typeof gameRead>>
      let responseStatus: number
      let responseBody: unknown

      test.beforeEach(async ({ playwright }) => {
        const fixture = await gameSessionCreate(playwright)
        session = fixture.session
        gameId = fixture.gameId
        before = await gameRead(session, gameId)
        await session.addCookies([
          {
            name: `game_player_${gameId}`,
            value: "invalid-token",
            url: "http://127.0.0.1:3000",
          },
        ])
        const response = await session.post(`/api/v1/games/${gameId}/teams`, {
          data: TEST_FIXTURES.team,
        })
        responseStatus = response.status()
        responseBody = await response.json()
      })

      test.afterEach(async () => {
        await session?.dispose()
      })

      test("rejects the request without changing game state", async () => {
        expect(responseStatus).toBe(401)
        expect(responseBody).toMatchObject({
          error: ApiErrorCode.UNAUTHORIZED,
        })
        expect(await gameRead(requireGameSession(session), gameId)).toEqual(
          before
        )
      })
    })

    test.describe("requests with a player identity from another game", () => {
      let session: APIRequestContext | undefined
      let sourceSession: APIRequestContext | undefined
      let gameId: string
      let before: Awaited<ReturnType<typeof gameRead>>
      let responseStatus: number
      let responseBody: unknown

      test.beforeEach(async ({ playwright }) => {
        const target = await gameSessionCreate(playwright)
        const source = await gameSessionCreate(playwright)
        session = target.session
        sourceSession = source.session
        gameId = target.gameId
        const claim = await sourceSession.post(
          `/api/v1/games/${source.gameId}/players`,
          { data: TEST_FIXTURES.player }
        )
        expect(claim.status()).toBe(201)
        const sourceState = await sourceSession.storageState()
        const sourcePlayerCookie = sourceState.cookies.find(
          ({ name }) => name === `game_player_${source.gameId}`
        )
        expect(sourcePlayerCookie).toBeDefined()
        if (!sourcePlayerCookie) {
          throw new Error("Expected source player identity cookie")
        }
        await session.addCookies([
          {
            name: `game_player_${gameId}`,
            value: sourcePlayerCookie.value,
            url: "http://127.0.0.1:3000",
          },
        ])

        before = await gameRead(session, gameId)
        const response = await session.post(`/api/v1/games/${gameId}/teams`, {
          data: TEST_FIXTURES.team,
        })
        responseStatus = response.status()
        responseBody = await response.json()
      })

      test.afterEach(async () => {
        await session?.dispose()
        await sourceSession?.dispose()
      })

      test("rejects the request without changing game state", async () => {
        expect(responseStatus).toBe(401)
        expect(responseBody).toMatchObject({
          error: ApiErrorCode.UNAUTHORIZED,
        })
        expect(await gameRead(requireGameSession(session), gameId)).toEqual(
          before
        )
      })
    })

    test.describe("requests with a valid game session", () => {
      let session: APIRequestContext | undefined
      let secondPlayerSession: APIRequestContext | undefined
      let eventSubscription:
        Awaited<ReturnType<typeof subscribeToGameStateEvents>> | undefined
      let scenario: {
        gameId: string
        responseStatus: number
        responseBody: {
          teamId: string
          name: string
          color: string
          score: number
        }
        gameState: GameReadResponse
      }

      test.beforeEach(async ({ playwright }) => {
        const fixture = await gameSessionCreate(playwright)
        const { gameId } = fixture
        const activeSession = fixture.session
        session = activeSession
        const claim = await activeSession.post(
          `/api/v1/games/${gameId}/players`,
          { data: TEST_FIXTURES.player }
        )
        expect(claim.status()).toBe(201)
        const response = await activeSession.post(
          `/api/v1/games/${gameId}/teams`,
          {
            data: TEST_FIXTURES.team,
          }
        )
        const result = await captureGameMutation(
          activeSession,
          gameId,
          response
        )
        scenario = { gameId, ...result }
      })

      test.afterEach(async () => {
        await eventSubscription?.close()
        eventSubscription = undefined
        await secondPlayerSession?.dispose()
        secondPlayerSession = undefined
        await session?.dispose()
      })

      test.describe("when the team membership key has the wrong Redis type", () => {
        let redis: ReturnType<typeof createTestRedisClient>
        let gameHashBefore: Record<string, string>
        let teamNamesBefore: string[]
        let teamColorsBefore: string[]
        let existingTeamHash: Record<string, string>
        let existingTeamKeys: string[]
        let responseStatus: number

        test.beforeEach(async () => {
          redis = createTestRedisClient()
          gameHashBefore = await redis.hgetall(redisKeys.game(scenario.gameId))
          teamNamesBefore = await redis.smembers(
            redisKeys.teamNames(scenario.gameId)
          )
          teamColorsBefore = await redis.smembers(
            redisKeys.teamColors(scenario.gameId)
          )
          existingTeamHash = await redis.hgetall(
            redisKeys.team(scenario.gameId, scenario.responseBody.teamId)
          )
          existingTeamKeys = await redis.keys(
            `${redisKeys.teamPrefix(scenario.gameId)}*`
          )
          await redis.set(
            redisKeys.teams(scenario.gameId),
            TEST_FIXTURES.redis.wrongTypeValue
          )

          const activeSession = requireGameSession(session)
          const response = await activeSession.post(
            `/api/v1/games/${scenario.gameId}/teams`,
            { data: { name: "Team with bad membership key", color: "#123456" } }
          )
          responseStatus = response.status()
        })

        test.afterEach(async () => {
          await redis.quit()
        })

        test("leaves all team-creation state unchanged", async () => {
          expect(responseStatus).toBe(500)
          expect(await redis.hgetall(redisKeys.game(scenario.gameId))).toEqual(
            gameHashBefore
          )
          expect(await redis.get(redisKeys.teams(scenario.gameId))).toBe(
            TEST_FIXTURES.redis.wrongTypeValue
          )
          expect(
            await redis.smembers(redisKeys.teamNames(scenario.gameId))
          ).toEqual(teamNamesBefore)
          expect(
            await redis.smembers(redisKeys.teamColors(scenario.gameId))
          ).toEqual(teamColorsBefore)
          expect(
            await redis.hgetall(
              redisKeys.team(scenario.gameId, scenario.responseBody.teamId)
            )
          ).toEqual(existingTeamHash)
          expect(
            await redis.keys(`${redisKeys.teamPrefix(scenario.gameId)}*`)
          ).toEqual(existingTeamKeys)
        })
      })

      test.describe("when the stored revision is invalid", () => {
        let redis: ReturnType<typeof createTestRedisClient>
        let gameHashBefore: Record<string, string>
        let teamNamesBefore: string[]
        let teamColorsBefore: string[]
        let teamMembershipBefore: string[]
        let teamKeysBefore: string[]
        let responseStatus: number

        test.beforeEach(async () => {
          redis = createTestRedisClient()
          gameHashBefore = await redis.hgetall(redisKeys.game(scenario.gameId))
          teamNamesBefore = await redis.smembers(
            redisKeys.teamNames(scenario.gameId)
          )
          teamColorsBefore = await redis.smembers(
            redisKeys.teamColors(scenario.gameId)
          )
          teamMembershipBefore = await redis.smembers(
            redisKeys.teams(scenario.gameId)
          )
          teamKeysBefore = (
            await redis.keys(`${redisKeys.teamPrefix(scenario.gameId)}*`)
          ).sort()
          await redis.hset(
            redisKeys.game(scenario.gameId),
            "revision",
            TEST_FIXTURES.redis.invalidRevision
          )

          const activeSession = requireGameSession(session)
          const response = await activeSession.post(
            `/api/v1/games/${scenario.gameId}/teams`,
            {
              data: {
                name: "Team with invalid game revision",
                color: "#123456",
              },
            }
          )
          responseStatus = response.status()
        })

        test.afterEach(async () => {
          await redis.quit()
        })

        test("leaves team records and indexes unchanged", async () => {
          expect(responseStatus).toBe(500)
          expect(await redis.hgetall(redisKeys.game(scenario.gameId))).toEqual({
            ...gameHashBefore,
            revision: TEST_FIXTURES.redis.invalidRevision,
          })
          expect(
            await redis.smembers(redisKeys.teamNames(scenario.gameId))
          ).toEqual(teamNamesBefore)
          expect(
            await redis.smembers(redisKeys.teamColors(scenario.gameId))
          ).toEqual(teamColorsBefore)
          expect(
            await redis.smembers(redisKeys.teams(scenario.gameId))
          ).toEqual(teamMembershipBefore)
          expect(
            (
              await redis.keys(`${redisKeys.teamPrefix(scenario.gameId)}*`)
            ).sort()
          ).toEqual(teamKeysBefore)
        })
      })

      test("returns the created team and persists it", async () => {
        await test.step("API response", () => {
          expect(scenario.responseStatus).toBe(201)
          expect(scenario.responseBody).toMatchObject({
            name: TEST_FIXTURES.team.name,
            color: TEST_FIXTURES.team.color.toLowerCase(),
            score: 0,
          })
        })

        await test.step("Redis game state", () => {
          expect(scenario.gameState).toMatchObject({
            game: { gameId: scenario.gameId },
            teams: [
              expect.objectContaining({
                teamId: scenario.responseBody.teamId,
                name: TEST_FIXTURES.team.name,
                color: TEST_FIXTURES.team.color.toLowerCase(),
                score: 0,
              }),
            ],
            players: [
              expect.objectContaining({
                playerId: expect.any(String),
                name: TEST_FIXTURES.player.name,
                teamId: scenario.responseBody.teamId,
              }),
            ],
          })
        })
      })

      test.describe("when the creator switches from a solo team", () => {
        let revisionBeforeSwitch: number
        let createdTeamId: string
        let state: Awaited<ReturnType<typeof gameRead>>

        test.beforeEach(async () => {
          const activeSession = requireGameSession(session)
          const ready = await activeSession.post(
            `/api/v1/games/${scenario.gameId}/players/ready`
          )
          expect(ready.status()).toBe(200)
          revisionBeforeSwitch = (
            await gameRead(activeSession, scenario.gameId)
          ).game.revision

          const response = await activeSession.post(
            `/api/v1/games/${scenario.gameId}/teams`,
            { data: { name: "New team", color: "#123456" } }
          )
          expect(response.status()).toBe(201)
          createdTeamId = (await response.json()).teamId
          state = await gameRead(activeSession, scenario.gameId)
        })

        test("moves the creator, resets readiness, and deletes the empty old team", async () => {
          const activeSession = requireGameSession(session)
          const redis = createTestRedisClient()
          try {
            const identityResponse = await activeSession.get(
              `/api/v1/games/${scenario.gameId}/players/me`
            )
            const { playerId } = await identityResponse.json()
            expect(state.game.revision).toBe(revisionBeforeSwitch + 1)
            expect(state.teams).toHaveLength(1)
            expect(state.teams[0]).toMatchObject({
              teamId: createdTeamId,
              name: "New team",
            })
            expect(playersOnTeam(state, createdTeamId)).toEqual([
              {
                playerId,
                name: TEST_FIXTURES.player.name,
                teamId: createdTeamId,
              },
            ])
            expect(state.lobby.readinessByPlayerId[playerId]).toBe(false)
            expect(
              await redis.sismember(
                redisKeys.teamPlayers(scenario.gameId, createdTeamId),
                playerId
              )
            ).toBe(1)
            expect(
              await redis.hget(
                redisKeys.gamePlayer(scenario.gameId, playerId),
                "team_id"
              )
            ).toBe(createdTeamId)
            expect(
              await redis.exists(
                redisKeys.team(scenario.gameId, scenario.responseBody.teamId)
              )
            ).toBe(0)
            expect(
              await redis.sismember(
                redisKeys.teamNames(scenario.gameId),
                TEST_FIXTURES.team.name.toLowerCase()
              )
            ).toBe(0)
            expect(
              await redis.sismember(
                redisKeys.teamColors(scenario.gameId),
                TEST_FIXTURES.team.color.toLowerCase()
              )
            ).toBe(0)
          } finally {
            await redis.quit()
          }
        })
      })

      test.describe("when another member remains on the creator's old team", () => {
        let revisionBeforeSwitch: number
        let createdTeamId: string
        let state: Awaited<ReturnType<typeof gameRead>>

        test.beforeEach(async ({ playwright }) => {
          const activeSession = requireGameSession(session)
          secondPlayerSession = await createPlayerApiContext(
            playwright,
            activeSession
          )
          const claim = await secondPlayerSession.post(
            `/api/v1/games/${scenario.gameId}/players`,
            { data: { name: "Bob" } }
          )
          expect(claim.status()).toBe(201)
          const assignment = await secondPlayerSession.post(
            `/api/v1/games/${scenario.gameId}/teams/${scenario.responseBody.teamId}/players`
          )
          expect(assignment.status()).toBe(200)
          revisionBeforeSwitch = (
            await gameRead(activeSession, scenario.gameId)
          ).game.revision

          const response = await activeSession.post(
            `/api/v1/games/${scenario.gameId}/teams`,
            { data: { name: "New team", color: "#123456" } }
          )
          expect(response.status()).toBe(201)
          createdTeamId = (await response.json()).teamId
          state = await gameRead(activeSession, scenario.gameId)
        })

        test("keeps the old team and assigns its remaining player to it", async () => {
          expect(state.game.revision).toBe(revisionBeforeSwitch + 1)
          expect(state.teams).toHaveLength(2)
          expect(playersOnTeam(state, scenario.responseBody.teamId)).toEqual(
            expect.arrayContaining([expect.objectContaining({ name: "Bob" })])
          )
          expect(playersOnTeam(state, createdTeamId)).toEqual(
            expect.arrayContaining([
              expect.objectContaining({
                name: TEST_FIXTURES.player.name,
                teamId: createdTeamId,
              }),
            ])
          )
        })
      })

      test.describe("when the creator's old team has a legacy Unicode name", () => {
        let responseStatus: number
        let createdTeamId: string
        let state: Awaited<ReturnType<typeof gameRead>>
        let redis: ReturnType<typeof createTestRedisClient>

        test.beforeEach(async () => {
          const activeSession = requireGameSession(session)
          redis = createTestRedisClient()
          const oldTeamId = scenario.responseBody.teamId
          const oldTeamKey = redisKeys.team(scenario.gameId, oldTeamId)
          await redis.hset(oldTeamKey, "name", "NORTH\u00a0STAR")
          await redis.hdel(oldTeamKey, "normalized_name")
          await redis.srem(
            redisKeys.teamNames(scenario.gameId),
            TEST_FIXTURES.team.name.toLowerCase()
          )
          await redis.sadd(redisKeys.teamNames(scenario.gameId), "north star")

          const response = await activeSession.post(
            `/api/v1/games/${scenario.gameId}/teams`,
            { data: { name: "New team", color: "#123456" } }
          )
          responseStatus = response.status()
          if (responseStatus === 201) {
            createdTeamId = (await response.json()).teamId
          }
          state = await gameRead(activeSession, scenario.gameId)
        })

        test.afterEach(async () => {
          await redis.quit()
        })

        test("switches the creator and releases the canonical legacy name", async () => {
          expect(responseStatus).toBe(201)
          expect(state.teams).toHaveLength(1)
          expect(state.teams[0]).toMatchObject({ teamId: createdTeamId })
          expect(playersOnTeam(state, createdTeamId)).toEqual([
            expect.objectContaining({
              name: TEST_FIXTURES.player.name,
              teamId: createdTeamId,
            }),
          ])
          expect(
            await redis.sismember(
              redisKeys.teamNames(scenario.gameId),
              "north star"
            )
          ).toBe(0)
        })
      })

      test.describe("when a team is created", () => {
        let beforeRevision: number
        let responseStatus: number
        let event: unknown
        let state: Awaited<ReturnType<typeof gameRead>>

        test.beforeEach(async () => {
          const activeSession = requireGameSession(session)
          beforeRevision = (await gameRead(activeSession, scenario.gameId)).game
            .revision
          eventSubscription = await subscribeToGameStateEvents(scenario.gameId)
          const response = await activeSession.post(
            `/api/v1/games/${scenario.gameId}/teams`,
            { data: { name: "Team event", color: "#123456" } }
          )
          responseStatus = response.status()
          event = await eventSubscription.nextMessage()
          state = await gameRead(activeSession, scenario.gameId)
        })

        test("publishes the complete changed game snapshot", async () => {
          expect(responseStatus).toBe(201)
          expect(event).toEqual({
            type: GameEventType.STATE_CHANGED,
            data: state,
          })
          expect(await eventSubscription?.hasMessageAfterPing()).toBe(false)
          expect(state.game.revision).toBe(beforeRevision + 1)
        })
      })

      test.describe("when a team name is already reserved", () => {
        let before: Awaited<ReturnType<typeof gameRead>>
        let responseStatus: number
        let responseBody: unknown

        test.beforeEach(async () => {
          const activeSession = requireGameSession(session)
          expect(
            (
              await activeSession.post(
                `/api/v1/games/${scenario.gameId}/players/ready`
              )
            ).status()
          ).toBe(200)
          before = await gameRead(activeSession, scenario.gameId)
          const response = await activeSession.post(
            `/api/v1/games/${scenario.gameId}/teams`,
            { data: { name: TEST_FIXTURES.team.name, color: "#112233" } }
          )
          responseStatus = response.status()
          responseBody = await response.json()
        })

        test("rejects creation without changing membership or readiness", async () => {
          const activeSession = requireGameSession(session)
          expect(responseStatus).toBe(409)
          expect(responseBody).toMatchObject({
            error: ApiErrorCode.TEAM_NAME_NOT_AVAILABLE,
          })
          expect(await gameRead(activeSession, scenario.gameId)).toEqual(before)
        })
      })

      test.describe("when a team color is already reserved", () => {
        let before: Awaited<ReturnType<typeof gameRead>>
        let responseStatus: number
        let responseBody: unknown

        test.beforeEach(async () => {
          const activeSession = requireGameSession(session)
          expect(
            (
              await activeSession.post(
                `/api/v1/games/${scenario.gameId}/players/ready`
              )
            ).status()
          ).toBe(200)
          before = await gameRead(activeSession, scenario.gameId)
          const response = await activeSession.post(
            `/api/v1/games/${scenario.gameId}/teams`,
            {
              data: {
                name: "Different team",
                color: TEST_FIXTURES.team.color,
              },
            }
          )
          responseStatus = response.status()
          responseBody = await response.json()
        })

        test("rejects creation without changing membership or readiness", async () => {
          const activeSession = requireGameSession(session)
          expect(responseStatus).toBe(409)
          expect(responseBody).toMatchObject({
            error: ApiErrorCode.TEAM_COLOUR_NOT_AVAILABLE,
          })
          expect(await gameRead(activeSession, scenario.gameId)).toEqual(before)
        })
      })

      test("returns game not found when the game no longer exists", async () => {
        const activeSession = requireGameSession(session)
        await deleteGameRecord(scenario.gameId)
        const missingGame = await activeSession.post(
          `/api/v1/games/${scenario.gameId}/teams`,
          { data: { name: "Another team", color: "#112233" } }
        )
        expect(missingGame.status()).toBe(404)
        expect(await missingGame.json()).toMatchObject({
          error: ApiErrorCode.GAME_NOT_FOUND,
        })
      })

      test("allows only one concurrent creation of a team with the same name", async () => {
        const activeSession = requireGameSession(session)

        const responses = await Promise.all([
          activeSession.post(`/api/v1/games/${scenario.gameId}/teams`, {
            data: { name: "Concurrent team", color: "#112233" },
          }),
          activeSession.post(`/api/v1/games/${scenario.gameId}/teams`, {
            data: { name: "Concurrent team", color: "#112233" },
          }),
        ])
        expect(responses.map((response) => response.status()).sort()).toEqual([
          201, 409,
        ])
        const conflict = responses.find((response) => response.status() === 409)
        if (!conflict) {
          throw new Error("Expected one concurrent team request to conflict")
        }
        expect(await conflict.json()).toMatchObject({
          error: ApiErrorCode.TEAM_NAME_NOT_AVAILABLE,
        })
        expect(
          (await gameRead(activeSession, scenario.gameId)).teams
        ).toHaveLength(1)
      })
    })
  })

  test.describe("PATCH /api/v1/games/:gameId/teams/:teamId/score", () => {
    test.describe("requests without a valid game session", () => {
      let session: APIRequestContext | undefined
      let unauthenticated: APIRequestContext | undefined
      let scenario: { status: number; body: unknown }

      test.beforeEach(async ({ playwright }) => {
        const fixture = await gameSessionCreate(playwright)
        session = fixture.session
        const { teamId } = await teamCreate(session, fixture.gameId)
        unauthenticated = await createApiContext(playwright)
        scenario = await captureResponse(
          await sendRequest(
            unauthenticated,
            `/api/v1/games/${fixture.gameId}/teams/${teamId}/score`,
            "patch",
            { delta: 7 }
          )
        )
      })

      test.afterEach(async () => {
        await session?.dispose()
        await unauthenticated?.dispose()
      })

      test("returns 401", () => {
        expect(scenario.status).toBe(401)
        expect(scenario.body).toMatchObject({
          error: ApiErrorCode.UNAUTHORIZED,
        })
      })
    })

    test.describe("requests with a valid game session", () => {
      let session: APIRequestContext | undefined
      let eventSubscription:
        Awaited<ReturnType<typeof subscribeToGameStateEvents>> | undefined
      let scenario: {
        gameId: string
        teamId: string
        responseStatus: number
        responseBody: unknown
        gameState: unknown
      }

      test.beforeEach(async ({ playwright }) => {
        const fixture = await gameSessionCreate(playwright)
        const { gameId } = fixture
        const activeSession = fixture.session
        session = activeSession
        const { teamId } = await teamCreate(activeSession, gameId)
        const response = await activeSession.patch(
          `/api/v1/games/${gameId}/teams/${teamId}/score`,
          { data: { delta: 7 } }
        )
        scenario = {
          gameId,
          teamId,
          ...(await captureGameMutation(activeSession, gameId, response)),
        }
      })

      test.afterEach(async () => {
        await eventSubscription?.close()
        eventSubscription = undefined
        await session?.dispose()
      })

      test.describe("when the stored revision is invalid", () => {
        let redis: ReturnType<typeof createTestRedisClient>
        let teamHashBefore: Record<string, string>
        let gameHashBefore: Record<string, string>
        let responseStatus: number

        test.beforeEach(async () => {
          redis = createTestRedisClient()
          teamHashBefore = await redis.hgetall(
            redisKeys.team(scenario.gameId, scenario.teamId)
          )
          gameHashBefore = await redis.hgetall(redisKeys.game(scenario.gameId))
          await redis.hset(
            redisKeys.game(scenario.gameId),
            "revision",
            TEST_FIXTURES.redis.invalidRevision
          )

          const activeSession = requireGameSession(session)
          const response = await activeSession.patch(
            `/api/v1/games/${scenario.gameId}/teams/${scenario.teamId}/score`,
            { data: { delta: 1 } }
          )
          responseStatus = response.status()
        })

        test.afterEach(async () => {
          await redis.quit()
        })

        test("leaves the score and revision unchanged", async () => {
          expect(responseStatus).toBe(500)
          expect(
            await redis.hgetall(
              redisKeys.team(scenario.gameId, scenario.teamId)
            )
          ).toEqual(teamHashBefore)
          expect(await redis.hgetall(redisKeys.game(scenario.gameId))).toEqual({
            ...gameHashBefore,
            revision: TEST_FIXTURES.redis.invalidRevision,
          })
        })
      })

      test("returns and persists the updated score", async () => {
        await test.step("API response", () => {
          expect(scenario.responseStatus).toBe(200)
          expect(scenario.responseBody).toMatchObject({
            teamId: scenario.teamId,
            score: 7,
          })
        })

        await test.step("Redis game state", () => {
          expect(scenario.gameState).toMatchObject({
            game: { gameId: scenario.gameId },
            teams: [
              expect.objectContaining({ teamId: scenario.teamId, score: 7 }),
            ],
          })
        })
      })

      test.describe("when a score changes", () => {
        let beforeRevision: number
        let responseStatus: number
        let event: unknown
        let state: Awaited<ReturnType<typeof gameRead>>

        test.beforeEach(async () => {
          const activeSession = requireGameSession(session)
          beforeRevision = (await gameRead(activeSession, scenario.gameId)).game
            .revision
          eventSubscription = await subscribeToGameStateEvents(scenario.gameId)
          const response = await activeSession.patch(
            `/api/v1/games/${scenario.gameId}/teams/${scenario.teamId}/score`,
            { data: { delta: 2 } }
          )
          responseStatus = response.status()
          event = await eventSubscription.nextMessage()
          state = await gameRead(activeSession, scenario.gameId)
        })

        test("publishes the complete changed game snapshot", () => {
          expect(responseStatus).toBe(200)
          expect(event).toEqual({
            type: GameEventType.STATE_CHANGED,
            data: state,
          })
          expect(state.game.revision).toBe(beforeRevision + 1)
        })
      })

      test.describe("when the score adjustment is zero", () => {
        let responseStatus: number
        let before: Awaited<ReturnType<typeof gameRead>>
        let after: Awaited<ReturnType<typeof gameRead>>
        let receivedEvent: boolean

        test.beforeEach(async () => {
          const activeSession = requireGameSession(session)
          before = await gameRead(activeSession, scenario.gameId)
          eventSubscription = await subscribeToGameStateEvents(scenario.gameId)
          const response = await activeSession.patch(
            `/api/v1/games/${scenario.gameId}/teams/${scenario.teamId}/score`,
            { data: { delta: 0 } }
          )
          responseStatus = response.status()
          after = await gameRead(activeSession, scenario.gameId)
          receivedEvent = await eventSubscription.hasMessageAfterPing()
        })

        test("keeps the game revision unchanged and publishes no event", () => {
          expect(responseStatus).toBe(200)
          expect(after).toEqual(before)
          expect(receivedEvent).toBe(false)
        })
      })

      test("returns team not found when the team does not exist", async () => {
        const activeSession = requireGameSession(session)
        const response = await activeSession.patch(
          `/api/v1/games/${scenario.gameId}/teams/${MISSING_ENTITY_ID}/score`,
          { data: { delta: 1 } }
        )
        expect(response.status()).toBe(404)
        expect(await response.json()).toMatchObject({
          error: ApiErrorCode.TEAM_NOT_FOUND,
        })
      })

      test("applies concurrent score changes without losing increments", async () => {
        const activeSession = requireGameSession(session)

        const before = await gameRead(activeSession, scenario.gameId)
        const deltas = [1, 2, 3, 4, 5]
        const responses = await Promise.all(
          deltas.map((delta) =>
            activeSession.patch(
              `/api/v1/games/${scenario.gameId}/teams/${scenario.teamId}/score`,
              { data: { delta } }
            )
          )
        )
        expect(responses.map((response) => response.status())).toEqual(
          Array(deltas.length).fill(200)
        )

        const after = await gameRead(activeSession, scenario.gameId)
        expect(after.teams[0].score).toBe(
          before.teams[0].score +
            deltas.reduce((total, delta) => total + delta, 0)
        )
        expect(after.game.revision).toBe(before.game.revision + deltas.length)
      })

      test("returns game not found when the game does not exist", async () => {
        const activeSession = requireGameSession(session)
        await deleteGameRecord(scenario.gameId)
        const response = await activeSession.patch(
          `/api/v1/games/${scenario.gameId}/teams/${scenario.teamId}/score`,
          { data: { delta: 1 } }
        )
        expect(response.status()).toBe(404)
        expect(await response.json()).toMatchObject({
          error: ApiErrorCode.GAME_NOT_FOUND,
        })
      })
    })
  })

  test.describe("DELETE /api/v1/games/:gameId/teams/:teamId", () => {
    let session: APIRequestContext | undefined
    let unauthenticated: APIRequestContext | undefined
    let eventSubscription:
      Awaited<ReturnType<typeof subscribeToGameStateEvents>> | undefined
    let scenario: {
      gameId: string
      teamId: string
      playerId: string
      before: Awaited<ReturnType<typeof gameRead>>
    }

    test.beforeEach(async ({ playwright }) => {
      const fixture = await gameSessionCreate(playwright)
      session = fixture.session
      unauthenticated = await createApiContext(playwright)
      const { teamId } = await teamCreate(session, fixture.gameId)
      const claim = await session.post(
        `/api/v1/games/${fixture.gameId}/players`,
        { data: TEST_FIXTURES.player }
      )
      expect(claim.status()).toBe(201)
      const { playerId } = await claim.json()
      const assignment = await session.post(
        `/api/v1/games/${fixture.gameId}/teams/${teamId}/players`
      )
      expect(assignment.status()).toBe(200)
      const ready = await session.post(
        `/api/v1/games/${fixture.gameId}/players/ready`
      )
      expect(ready.status()).toBe(200)
      scenario = {
        gameId: fixture.gameId,
        teamId,
        playerId,
        before: await gameRead(session, fixture.gameId),
      }
    })

    test.afterEach(async () => {
      await eventSubscription?.close()
      eventSubscription = undefined
      await session?.dispose()
      await unauthenticated?.dispose()
    })

    test("requires a valid room session", async () => {
      const activeUnauthenticated = requireGameSession(unauthenticated)
      const response = await activeUnauthenticated.delete(
        `/api/v1/games/${scenario.gameId}/teams/${scenario.teamId}`
      )

      expect(response.status()).toBe(401)
      expect(await response.json()).toMatchObject({
        error: ApiErrorCode.UNAUTHORIZED,
      })
    })

    test("deletes the team, unassigns its players, and publishes one updated snapshot", async () => {
      const activeSession = requireGameSession(session)
      eventSubscription = await subscribeToGameStateEvents(scenario.gameId)

      const response = await activeSession.delete(
        `/api/v1/games/${scenario.gameId}/teams/${scenario.teamId}`
      )
      const state = await gameRead(activeSession, scenario.gameId)
      const event = await eventSubscription.nextMessage()

      expect(response.status()).toBe(200)
      expect(await response.json()).toMatchObject({
        teamId: scenario.teamId,
        message: "Team deleted",
      })
      expect(state.game.revision).toBe(scenario.before.game.revision + 1)
      expect(state.teams).toEqual([])
      expect(state.players.filter((player) => player.teamId === null)).toEqual([
        {
          playerId: scenario.playerId,
          name: TEST_FIXTURES.player.name,
          teamId: null,
        },
      ])
      expect(event).toEqual({
        type: GameEventType.STATE_CHANGED,
        data: state,
      })
    })

    test("returns team not found when the requested team does not exist", async () => {
      const activeSession = requireGameSession(session)

      const response = await activeSession.delete(
        `/api/v1/games/${scenario.gameId}/teams/${MISSING_ENTITY_ID}`
      )

      expect(response.status()).toBe(404)
      expect(await response.json()).toMatchObject({
        error: ApiErrorCode.TEAM_NOT_FOUND,
      })
      expect(await gameRead(activeSession, scenario.gameId)).toEqual(
        scenario.before
      )
    })
  })
})
