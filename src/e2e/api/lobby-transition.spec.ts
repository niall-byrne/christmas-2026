import { expect, test } from "@/e2e/resources/test"
import type { APIRequestContext } from "@playwright/test"
import { ApiErrorCode } from "@/contracts/game/api/data"
import { createApiContext, createPlayerApiContext } from "@/e2e/resources/api"
import { createGameSession, readGame } from "@/e2e/resources/games"
import { claimPlayer } from "@/e2e/resources/players"
import { createTeam } from "@/e2e/resources/teams"
import { createTestRedisClient } from "@/e2e/resources/redis"
import { redisKeys } from "@/game/api/redis/redisKeys"
import { TEST_FIXTURES } from "@/e2e/resources/fixtures"

test.describe("Lobby-to-game transition", () => {
  const sessions: APIRequestContext[] = []

  function track(session: APIRequestContext) {
    sessions.push(session)
    return session
  }

  function gamePath(gameId: string) {
    return `/api/v1/games/${gameId}`
  }

  function teamPlayersPath(gameId: string, teamId: string) {
    return `${gamePath(gameId)}/teams/${teamId}/players`
  }

  function readyPath(gameId: string) {
    return `${gamePath(gameId)}/players/ready`
  }

  test.afterEach(async () => {
    await Promise.all(sessions.splice(0).map((session) => session.dispose()))
  })

  test.describe("with complete consensus", () => {
    let gameId: string
    let roomSession: APIRequestContext
    let aliceSession: APIRequestContext
    let bobSession: APIRequestContext
    let teamId: string

    test.beforeEach(async ({ playwright }) => {
      const fixture = await createGameSession(playwright)
      gameId = fixture.gameId
      roomSession = track(fixture.session)
      aliceSession = track(
        await createPlayerApiContext(playwright, roomSession)
      )
      bobSession = track(await createPlayerApiContext(playwright, roomSession))

      await claimPlayer(aliceSession, gameId, "Alice")
      await claimPlayer(bobSession, gameId, "Bob")
      teamId = (await createTeam(roomSession, gameId)).teamId
      await aliceSession.post(teamPlayersPath(gameId, teamId))
      await bobSession.post(teamPlayersPath(gameId, teamId))
      await aliceSession.post(readyPath(gameId))
      await bobSession.post(readyPath(gameId))
    })

    test("starts at level 1 and increments revision once", async () => {
      const before = await readGame(roomSession, gameId)
      const response = await aliceSession.patch(gamePath(gameId), {
        data: { level: 1, expectedRevision: before.revision },
      })

      expect(response.status()).toBe(200)
      expect(await readGame(roomSession, gameId)).toMatchObject({
        level: 1,
        revision: before.revision + 1,
      })

      const stale = await aliceSession.patch(gamePath(gameId), {
        data: { level: 1, expectedRevision: before.revision },
      })
      expect(stale.status()).toBe(409)
      expect(await stale.json()).toMatchObject({
        error: ApiErrorCode.GAME_REVISION_CONFLICT,
      })

      const restarted = await aliceSession.patch(gamePath(gameId), {
        data: { level: 1, expectedRevision: before.revision + 1 },
      })
      expect(restarted.status()).toBe(409)
      expect(await restarted.json()).toMatchObject({
        error: ApiErrorCode.GAME_NOT_IN_LOBBY,
      })
    })

    const malformedRevisions: Array<[string, unknown]> = [
      ["zero", 0],
      ["negative", -1],
      ["fractional", 1.5],
      ["numeric string", "1"],
      ["null", null],
      ["unsafe integer", Number.MAX_SAFE_INTEGER + 1],
    ]

    for (const [label, expectedRevision] of malformedRevisions) {
      test.describe(`when expectedRevision is ${label}`, () => {
        let scenario: {
          status: number
          body: unknown
          state: unknown
          revisionBefore: number
        }

        test.beforeEach(async () => {
          const before = await readGame(roomSession, gameId)
          const response = await aliceSession.patch(gamePath(gameId), {
            data: { level: 1, expectedRevision },
          })
          scenario = {
            status: response.status(),
            body: await response.json(),
            state: await readGame(roomSession, gameId),
            revisionBefore: before.revision,
          }
        })

        test("rejects the malformed revision and leaves the lobby unchanged", () => {
          expect(scenario.status).toBe(400)
          expect(scenario.body).toMatchObject({
            error: ApiErrorCode.INVALID_EXPECTED_REVISION,
          })
          expect(scenario.state).toMatchObject({ level: 0 })
          expect(scenario.state).toMatchObject({
            revision: scenario.revisionBefore,
          })
        })
      })
    }

    test("rejects a stale expected revision", async () => {
      const before = await readGame(roomSession, gameId)
      const response = await aliceSession.patch(gamePath(gameId), {
        data: { level: 1, expectedRevision: before.revision - 1 },
      })

      expect(response.status()).toBe(409)
      expect(await response.json()).toMatchObject({
        error: ApiErrorCode.GAME_REVISION_CONFLICT,
      })
      expect(await readGame(roomSession, gameId)).toMatchObject({
        level: 0,
        revision: before.revision,
      })
    })

    test("rejects a missing expected revision", async () => {
      const response = await aliceSession.patch(gamePath(gameId), {
        data: { level: 1 },
      })

      expect(response.status()).toBe(400)
      expect(await response.json()).toMatchObject({
        error: ApiErrorCode.INVALID_EXPECTED_REVISION,
      })
    })

    test("rejects an unready player", async () => {
      await bobSession.delete(readyPath(gameId))
      const before = await readGame(roomSession, gameId)
      const response = await aliceSession.patch(gamePath(gameId), {
        data: { level: 1, expectedRevision: before.revision },
      })

      expect(response.status()).toBe(409)
      expect(await response.json()).toMatchObject({
        error: ApiErrorCode.LOBBY_CONSENSUS_NOT_MET,
      })
    })

    test("rejects level 1 combined with a name update", async () => {
      const before = await readGame(roomSession, gameId)
      const response = await aliceSession.patch(gamePath(gameId), {
        data: {
          level: 1,
          expectedRevision: before.revision,
          name: "Should not change",
        },
      })

      expect(response.status()).toBe(400)
      expect(await readGame(roomSession, gameId)).toMatchObject({
        level: 0,
        name: before.name,
        revision: before.revision,
      })
    })

    test("rejects an unassigned player", async () => {
      await bobSession.delete(teamPlayersPath(gameId, teamId))
      const before = await readGame(roomSession, gameId)
      const response = await aliceSession.patch(gamePath(gameId), {
        data: { level: 1, expectedRevision: before.revision },
      })

      expect(response.status()).toBe(409)
      expect(await response.json()).toMatchObject({
        error: ApiErrorCode.LOBBY_CONSENSUS_NOT_MET,
      })
    })

    test("requires a valid room session", async ({ playwright }) => {
      const anonymous = track(await createApiContext(playwright))
      const before = await readGame(roomSession, gameId)
      const response = await anonymous.patch(gamePath(gameId), {
        data: { level: 1, expectedRevision: before.revision },
      })

      expect(response.status()).toBe(401)
      expect(await response.json()).toMatchObject({
        error: ApiErrorCode.UNAUTHORIZED,
      })
    })

    test("requires a valid player identity", async () => {
      const before = await readGame(roomSession, gameId)
      const response = await roomSession.patch(gamePath(gameId), {
        data: { level: 1, expectedRevision: before.revision },
      })

      expect(response.status()).toBe(401)
      expect(await response.json()).toMatchObject({
        error: ApiErrorCode.UNAUTHORIZED,
      })
    })
  })

  test.describe("atomic start behavior", () => {
    let gameId: string
    let roomSession: APIRequestContext
    let aliceSession: APIRequestContext
    let bobSession: APIRequestContext

    test.beforeEach(async ({ playwright }) => {
      const fixture = await createGameSession(playwright)
      gameId = fixture.gameId
      roomSession = track(fixture.session)
      aliceSession = track(
        await createPlayerApiContext(playwright, roomSession)
      )
      bobSession = track(await createPlayerApiContext(playwright, roomSession))

      await claimPlayer(aliceSession, gameId, "Alice")
      await claimPlayer(bobSession, gameId, "Bob")
      const teamId = (await createTeam(roomSession, gameId)).teamId
      await aliceSession.post(teamPlayersPath(gameId, teamId))
      await bobSession.post(teamPlayersPath(gameId, teamId))
      await aliceSession.post(readyPath(gameId))
      await bobSession.post(readyPath(gameId))
    })

    test("allows exactly one concurrent start request", async () => {
      const before = await readGame(roomSession, gameId)
      const bodies = {
        data: { level: 1, expectedRevision: before.revision },
      }
      const responses = await Promise.all([
        aliceSession.patch(gamePath(gameId), bodies),
        bobSession.patch(gamePath(gameId), bodies),
      ])

      const statuses = responses.map((response) => response.status()).sort()
      expect(statuses).toEqual([200, 409].sort())

      const conflict = responses.find((response) => response.status() === 409)
      if (conflict) {
        expect(await conflict.json()).toMatchObject({
          error: expect.stringMatching(
            /^(GAME_REVISION_CONFLICT|GAME_NOT_IN_LOBBY)$/
          ),
        })
      }
      expect(await readGame(roomSession, gameId)).toMatchObject({
        level: 1,
        revision: before.revision + 1,
      })
    })

    test("reports corrupt team Redis state as internal server error", async () => {
      const redis = createTestRedisClient()
      try {
        const before = await readGame(roomSession, gameId)
        await redis.del(redisKeys.teams(gameId))
        await redis.set(redisKeys.teams(gameId), "not-a-set")
        const response = await aliceSession.patch(gamePath(gameId), {
          data: { level: 1, expectedRevision: before.revision },
        })

        expect(response.status()).toBe(500)
        expect(await response.json()).toMatchObject({
          error: ApiErrorCode.INTERNAL_SERVER_ERROR,
        })
        const gameHash = await redis.hgetall(redisKeys.game(gameId))
        expect(gameHash).toMatchObject({
          level: "0",
          revision: String(before.revision),
        })
      } finally {
        await redis.quit()
      }
    })

    test("reports more than two players in a team as invalid state", async () => {
      const redis = createTestRedisClient()
      try {
        const before = await readGame(roomSession, gameId)
        const teamIds = await redis.smembers(redisKeys.teams(gameId))
        const teamId = teamIds[0]
        if (!teamId) throw new Error("Expected one team")

        await redis.sadd(
          redisKeys.teamPlayers(gameId, teamId),
          "123456789012345678901234"
        )

        const response = await aliceSession.patch(gamePath(gameId), {
          data: { level: 1, expectedRevision: before.revision },
        })

        expect(response.status()).toBe(500)
        expect(await response.json()).toMatchObject({
          error: ApiErrorCode.INTERNAL_SERVER_ERROR,
        })
        const gameHash = await redis.hgetall(redisKeys.game(gameId))
        expect(gameHash).toMatchObject({
          level: "0",
          revision: String(before.revision),
        })
      } finally {
        await redis.quit()
      }
    })
  })

  test.describe("consensus boundaries", () => {
    let gameId: string
    let roomSession: APIRequestContext

    test.beforeEach(async ({ playwright }) => {
      const fixture = await createGameSession(playwright)
      gameId = fixture.gameId
      roomSession = track(fixture.session)
    })

    test("rejects a lobby with no teams", async ({ playwright }) => {
      const playerSession = track(
        await createPlayerApiContext(playwright, roomSession)
      )
      await claimPlayer(playerSession, gameId, "Alice")
      const before = await readGame(roomSession, gameId)
      const response = await playerSession.patch(gamePath(gameId), {
        data: { level: 1, expectedRevision: before.revision },
      })

      expect(response.status()).toBe(409)
      expect(await response.json()).toMatchObject({
        error: ApiErrorCode.LOBBY_CONSENSUS_NOT_MET,
      })
    })

    test("rejects an empty team", async ({ playwright }) => {
      const teamId = (await createTeam(roomSession, gameId)).teamId
      const playerSession = track(
        await createPlayerApiContext(playwright, roomSession)
      )
      await claimPlayer(playerSession, gameId, "Alice")
      await playerSession.post(teamPlayersPath(gameId, teamId))
      await playerSession.post(readyPath(gameId))

      const before = await readGame(roomSession, gameId)
      const response = await playerSession.patch(gamePath(gameId), {
        data: { level: 1, expectedRevision: before.revision },
      })

      expect(response.status()).toBe(409)
      expect(await response.json()).toMatchObject({
        error: ApiErrorCode.LOBBY_CONSENSUS_NOT_MET,
      })
    })

    test("rejects a one-player team", async ({ playwright }) => {
      const teamId = (await createTeam(roomSession, gameId)).teamId
      const playerSession = track(
        await createPlayerApiContext(playwright, roomSession)
      )
      await claimPlayer(playerSession, gameId, "Alice")
      await playerSession.post(teamPlayersPath(gameId, teamId))
      await playerSession.post(readyPath(gameId))

      const before = await readGame(roomSession, gameId)
      const response = await playerSession.patch(gamePath(gameId), {
        data: { level: 1, expectedRevision: before.revision },
      })

      expect(response.status()).toBe(409)
      expect(await response.json()).toMatchObject({
        error: ApiErrorCode.LOBBY_CONSENSUS_NOT_MET,
      })
    })

    test("starts a valid six-team twelve-player lobby", async ({
      playwright,
    }) => {
      const names = [
        "Alice",
        "Bob",
        "Cara",
        "Dan",
        "Eve",
        "Finn",
        "Gia",
        "Hank",
        "Ivy",
        "Jack",
        "Kate",
        "Liam",
      ]
      const fixture = await createGameSession(playwright, {
        name: "Maximum lobby",
        password: TEST_FIXTURES.game.password,
        bonusCard: "Test bonus card",
        cards: names.map((recipient, index) => ({
          recipient,
          identifier: `card-${index}`,
        })),
      } as never)
      const maxRoom = track(fixture.session)
      const playerSessions: APIRequestContext[] = []

      for (const name of names) {
        const playerSession = track(
          await createPlayerApiContext(playwright, maxRoom)
        )
        await claimPlayer(playerSession, fixture.gameId, name)
        playerSessions.push(playerSession)
      }

      for (let teamIndex = 0; teamIndex < 6; teamIndex += 1) {
        const response = await maxRoom.post(
          `${gamePath(fixture.gameId)}/teams`,
          {
            data: {
              name: `Team ${teamIndex + 1}`,
              color: `#${(teamIndex + 1).toString(16).padStart(6, "0")}`,
            },
          }
        )
        expect(response.status()).toBe(201)
        const team = await response.json()

        await playerSessions[teamIndex * 2]!.post(
          teamPlayersPath(fixture.gameId, team.teamId)
        )
        await playerSessions[teamIndex * 2 + 1]!.post(
          teamPlayersPath(fixture.gameId, team.teamId)
        )
      }

      for (const playerSession of playerSessions) {
        await playerSession.post(readyPath(fixture.gameId))
      }

      const before = await readGame(maxRoom, fixture.gameId)
      const response = await playerSessions[0]!.patch(
        gamePath(fixture.gameId),
        { data: { level: 1, expectedRevision: before.revision } }
      )

      expect(response.status()).toBe(200)
      expect(await readGame(maxRoom, fixture.gameId)).toMatchObject({
        level: 1,
        revision: before.revision + 1,
      })
    })

    test("rejects the sixth-team limit with a seventh team", async () => {
      for (let index = 0; index < 6; index += 1) {
        const response = await roomSession.post(`${gamePath(gameId)}/teams`, {
          data: {
            name: `Team ${index + 1}`,
            color: `#${String(index + 1).padStart(6, "0")}`,
          },
        })
        expect(response.status()).toBe(201)
      }

      const response = await roomSession.post(`${gamePath(gameId)}/teams`, {
        data: { name: "Team 7", color: "#777777" },
      })
      expect(response.status()).toBe(409)
      expect(await response.json()).toMatchObject({
        error: ApiErrorCode.TEAMS_LIMIT_REACHED,
      })
    })
  })

  test.describe("current player identity", () => {
    let gameId: string
    let roomSession: APIRequestContext
    let playerSession: APIRequestContext
    let playerId: string

    test.beforeEach(async ({ playwright }) => {
      const fixture = await createGameSession(playwright)
      gameId = fixture.gameId
      roomSession = track(fixture.session)
      playerSession = track(
        await createPlayerApiContext(playwright, roomSession)
      )
      playerId = (await claimPlayer(playerSession, gameId, "Alice")).playerId
    })

    test("restores an unassigned identity", async () => {
      const response = await playerSession.get(`${gamePath(gameId)}/players/me`)

      expect(response.status()).toBe(200)
      expect(await response.json()).toMatchObject({
        name: "Alice",
        teamId: null,
      })
      expect(response.headers()["set-cookie"]).toContain("Max-Age=")
    })

    test("returns the current assigned team", async () => {
      const teamId = (await createTeam(roomSession, gameId)).teamId
      await playerSession.post(teamPlayersPath(gameId, teamId))

      const response = await playerSession.get(`${gamePath(gameId)}/players/me`)
      expect(response.status()).toBe(200)
      expect(await response.json()).toMatchObject({ teamId })
    })

    test("rejects identity recovery without room access", async ({
      playwright,
    }) => {
      const anonymous = track(await createApiContext(playwright))
      const response = await anonymous.get(`${gamePath(gameId)}/players/me`)

      expect(response.status()).toBe(401)
      expect(await response.json()).toMatchObject({
        error: ApiErrorCode.UNAUTHORIZED,
      })
    })

    test("returns game not found for an expired game identity lookup", async () => {
      const redis = createTestRedisClient()
      try {
        await redis.del(redisKeys.game(gameId))
        const response = await playerSession.get(
          `${gamePath(gameId)}/players/me`
        )
        expect(response.status()).toBe(404)
        expect(await response.json()).toMatchObject({
          error: ApiErrorCode.GAME_NOT_FOUND,
        })
      } finally {
        await redis.quit()
      }
    })

    test("returns internal server error for a claimed player with missing name", async () => {
      const redis = createTestRedisClient()
      try {
        await redis.hdel(redisKeys.gamePlayer(gameId, playerId), "name")

        const response = await playerSession.get(
          `${gamePath(gameId)}/players/me`
        )
        expect(response.status()).toBe(500)
        expect(await response.json()).toMatchObject({
          error: ApiErrorCode.INTERNAL_SERVER_ERROR,
        })
      } finally {
        await redis.quit()
      }
    })

    test("expires an identity for a removed player", async () => {
      const remove = await playerSession.delete(`${gamePath(gameId)}/players`)
      expect(remove.status()).toBe(200)

      const response = await playerSession.get(`${gamePath(gameId)}/players/me`)
      expect(response.status()).toBe(401)
      expect(await response.json()).toMatchObject({
        error: ApiErrorCode.UNAUTHORIZED,
      })
    })
  })
})
