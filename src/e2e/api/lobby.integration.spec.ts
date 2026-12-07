import { expect, test } from "@/e2e/resources/test"
import type { APIRequestContext } from "@playwright/test"
import type { GameReadResponse, TeamState } from "@/contracts/game/api/data"
import { ApiErrorCode, GameEventType } from "@/contracts/game/api/data"
import { createPlayerApiContext } from "@/e2e/resources/api"
import { gameSessionCreate, gameRead } from "@/e2e/resources/games"
import { playerClaim } from "@/e2e/resources/players"
import {
  createTestRedisClient,
  subscribeToGameStateEvents,
} from "@/e2e/resources/redis"
import { TEST_FIXTURES } from "@/e2e/resources/fixtures"
import { teamCreate } from "@/e2e/resources/teams"
import { redisKeys } from "@/game/api/redis/redisKeys"
import { PlayerIdSchema } from "@/schemas/game/api"

test.describe("Lobby integration", () => {
  const GAME_WITH_FOUR_PLAYERS = {
    ...TEST_FIXTURES.game,
    cards: [
      ...TEST_FIXTURES.game.cards,
      { recipient: "Cara", identifier: "card-cara" },
      { recipient: "Dan", identifier: "card-dan" },
    ],
  }

  const GAME_WITH_THREE_PLAYERS = {
    ...TEST_FIXTURES.game,
    cards: [
      ...TEST_FIXTURES.game.cards,
      { recipient: "Cara", identifier: "card-cara" },
    ],
  }

  function playerPath(gameId: string) {
    return `/api/v1/games/${gameId}/players`
  }

  function readyPath(gameId: string) {
    return `${playerPath(gameId)}/ready`
  }

  function messagePath(gameId: string) {
    return `/api/v1/games/${gameId}/messages`
  }

  function teamPath(gameId: string, teamId: string) {
    return `/api/v1/games/${gameId}/teams/${teamId}`
  }

  function teamPlayersPath(gameId: string, teamId: string) {
    return `${teamPath(gameId, teamId)}/players`
  }

  function removeVotePath(gameId: string, playerId: string) {
    return `${playerPath(gameId)}/${playerId}/remove-vote`
  }

  const sessions: APIRequestContext[] = []
  const redisClients: ReturnType<typeof createTestRedisClient>[] = []
  const subscribers: Awaited<ReturnType<typeof subscribeToGameStateEvents>>[] =
    []

  function track(session: APIRequestContext) {
    sessions.push(session)
    return session
  }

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

  async function createPlayerSessions(
    playwright: Parameters<typeof gameSessionCreate>[0],
    roomSession: APIRequestContext,
    count: number
  ) {
    return Promise.all(
      Array.from({ length: count }, () =>
        createPlayerApiContext(playwright, roomSession).then(track)
      )
    )
  }

  async function claimPlayers(
    playerSessions: APIRequestContext[],
    gameId: string,
    names: string[]
  ) {
    return Promise.all(
      names.map((name, index) =>
        playerClaim(playerSessions[index]!, gameId, name)
      )
    )
  }

  async function createFourPlayerVoteScenario(
    playwright: Parameters<typeof gameSessionCreate>[0]
  ) {
    const fixture = await gameSessionCreate(playwright, GAME_WITH_FOUR_PLAYERS)
    const gameId = fixture.gameId
    const roomSession = track(fixture.session)
    const [targetSession, callerSession, anotherSession, fourthSession] =
      await createPlayerSessions(playwright, roomSession, 4)
    const [target, , another] = await claimPlayers(
      [targetSession!, callerSession!, anotherSession!, fourthSession!],
      gameId,
      ["Alice", "Bob", "Cara", "Dan"]
    )

    return {
      gameId,
      roomSession,
      targetSession: targetSession!,
      callerSession: callerSession!,
      anotherSession: anotherSession!,
      fourthSession: fourthSession!,
      targetPlayerId: target!.playerId,
      anotherPlayerId: another!.playerId,
    }
  }

  test.afterEach(async () => {
    await Promise.all([
      ...sessions.splice(0).map((session) => session.dispose()),
      ...redisClients.splice(0).map((client) => client.quit()),
      ...subscribers.splice(0).map((subscriber) => subscriber.close()),
    ])
  })

  test.describe("When players send messages in the lobby", () => {
    const MESSAGE_FIXTURES = {
      unassigned: "Checking in before choosing a team",
      assigned: `Ready to play with ${TEST_FIXTURES.team.name}`,
    } as const

    let gameId: string
    let roomSession: APIRequestContext
    let playerSession: APIRequestContext
    let playerId: string

    test.beforeEach(async ({ playwright }) => {
      const fixture = await gameSessionCreate(playwright)
      gameId = fixture.gameId
      roomSession = track(fixture.session)
      ;[playerSession] = await createPlayerSessions(playwright, roomSession, 1)
      playerId = (
        await playerClaim(playerSession!, gameId, TEST_FIXTURES.player.name)
      ).playerId
    })

    test.describe("when the player has not joined a team", () => {
      let responseStatus: number
      let revisionBefore: number
      let revisionAfter: number
      let event: unknown

      test.beforeEach(async () => {
        revisionBefore = (await gameRead(roomSession, gameId)).revision
        const subscriber = await createTrackedSubscriber(gameId)
        const response = await playerSession!.post(messagePath(gameId), {
          data: { text: MESSAGE_FIXTURES.unassigned },
        })
        responseStatus = response.status()
        event = await subscriber.nextMessage()
        revisionAfter = (await gameRead(roomSession, gameId)).revision
      })

      test("publishes the lobby message with no team context", () => {
        expect(responseStatus).toBe(202)
        expect(event).toMatchObject({
          type: GameEventType.MESSAGE_SENT,
          data: {
            gameId,
            sender: {
              id: playerId,
              name: TEST_FIXTURES.player.name,
              teamId: null,
              teamName: null,
              teamColor: null,
            },
            text: MESSAGE_FIXTURES.unassigned,
          },
        })
      })

      test("does not change game revision", () => {
        expect(revisionAfter).toBe(revisionBefore)
      })
    })

    test.describe("when the player has joined a team", () => {
      let responseStatus: number
      let revisionBefore: number
      let revisionAfter: number
      let event: unknown
      let teamId: string

      test.beforeEach(async () => {
        const team = await teamCreate(roomSession, gameId)
        teamId = team.teamId
        expect(
          (await playerSession!.post(teamPlayersPath(gameId, teamId))).status()
        ).toBe(200)
        revisionBefore = (await gameRead(roomSession, gameId)).revision
        const subscriber = await createTrackedSubscriber(gameId)
        const response = await playerSession!.post(messagePath(gameId), {
          data: { text: MESSAGE_FIXTURES.assigned },
        })
        responseStatus = response.status()
        event = await subscriber.nextMessage()
        revisionAfter = (await gameRead(roomSession, gameId)).revision
      })

      test("publishes the lobby message with the player's team context", () => {
        expect(responseStatus).toBe(202)
        expect(event).toMatchObject({
          type: GameEventType.MESSAGE_SENT,
          data: {
            gameId,
            sender: {
              id: playerId,
              name: TEST_FIXTURES.player.name,
              teamId,
              teamName: TEST_FIXTURES.team.name,
              teamColor: TEST_FIXTURES.team.color.toLowerCase(),
            },
            text: MESSAGE_FIXTURES.assigned,
          },
        })
      })

      test("does not change game revision", () => {
        expect(revisionAfter).toBe(revisionBefore)
      })
    })
  })

  test.describe("When a team is full", () => {
    let gameId: string
    let roomSession: APIRequestContext
    let thirdPlayerSession: APIRequestContext
    let firstTeamId: string
    let secondTeamId: string
    let firstPlayerId: string
    let thirdPlayerId: string
    let revisionBeforeAssignment: number

    test.beforeEach(async ({ playwright }) => {
      const fixture = await gameSessionCreate(
        playwright,
        GAME_WITH_THREE_PLAYERS
      )
      gameId = fixture.gameId
      roomSession = track(fixture.session)
      const [firstPlayerSession, secondPlayerSession, thirdSession] =
        await createPlayerSessions(playwright, roomSession, 3)
      thirdPlayerSession = thirdSession!

      firstTeamId = (await teamCreate(roomSession, gameId)).teamId
      secondTeamId = (await teamCreate(roomSession, gameId)).teamId
      firstPlayerId = (await playerClaim(firstPlayerSession!, gameId, "Alice"))
        .playerId
      await playerClaim(secondPlayerSession!, gameId, "Bob")
      thirdPlayerId = (await playerClaim(thirdPlayerSession, gameId, "Cara"))
        .playerId

      expect(
        (
          await firstPlayerSession!.post(teamPlayersPath(gameId, firstTeamId))
        ).status()
      ).toBe(200)
      expect(
        (
          await secondPlayerSession!.post(teamPlayersPath(gameId, firstTeamId))
        ).status()
      ).toBe(200)
      revisionBeforeAssignment = (await gameRead(roomSession, gameId)).revision
    })

    test("rejects a third player without changing the lobby state", async () => {
      const response = await thirdPlayerSession.post(
        teamPlayersPath(gameId, firstTeamId)
      )

      expect(response.status()).toBe(409)
      expect(await response.json()).toMatchObject({
        error: ApiErrorCode.TEAM_FULL,
      })
      const game = await gameRead(roomSession, gameId)
      expect(game.revision).toBe(revisionBeforeAssignment)
      expect(
        game.teams.find(
          ({ teamId }: { teamId: string }) => teamId === firstTeamId
        )?.players
      ).toEqual(
        expect.arrayContaining([
          { playerId: firstPlayerId, name: "Alice", ready: false },
          expect.objectContaining({ name: "Bob" }),
        ])
      )
      expect(
        game.teams.find(
          ({ teamId }: { teamId: string }) => teamId === secondTeamId
        )?.players
      ).toEqual([])
      expect(game.unassignedPlayers).toEqual([
        expect.objectContaining({ name: "Cara" }),
      ])
    })

    test("keeps a solo source team unchanged when switching into a full team", async () => {
      const sourceAssignment = await thirdPlayerSession.post(
        teamPlayersPath(gameId, secondTeamId)
      )
      expect(sourceAssignment.status()).toBe(200)
      const redis = createTrackedRedisClient()
      const sourceTeam = await redis.hgetall(
        redisKeys.team(gameId, secondTeamId)
      )
      const playerBefore = await redis.hgetall(
        redisKeys.gamePlayer(gameId, thirdPlayerId)
      )
      const revisionBeforeSwitch = (await gameRead(roomSession, gameId))
        .revision

      const response = await thirdPlayerSession.post(
        teamPlayersPath(gameId, firstTeamId)
      )

      expect(response.status()).toBe(409)
      expect(await response.json()).toMatchObject({
        error: ApiErrorCode.TEAM_FULL,
      })
      const state = await gameRead(roomSession, gameId)
      expect(state.revision).toBe(revisionBeforeSwitch)
      expect(
        state.teams.find(
          ({ teamId }: { teamId: string }) => teamId === secondTeamId
        )?.players
      ).toEqual([expect.objectContaining({ playerId: thirdPlayerId })])
      expect(
        state.teams.find(
          ({ teamId }: { teamId: string }) => teamId === firstTeamId
        )?.players
      ).toHaveLength(2)
      expect(
        await redis.hgetall(redisKeys.gamePlayer(gameId, thirdPlayerId))
      ).toEqual(playerBefore)
      expect(
        await redis.smembers(redisKeys.teamPlayers(gameId, secondTeamId))
      ).toEqual([thirdPlayerId])
      expect(
        await redis.smembers(redisKeys.teamPlayers(gameId, firstTeamId))
      ).toHaveLength(2)
      expect(await redis.exists(redisKeys.team(gameId, secondTeamId))).toBe(1)
      expect(await redis.sismember(redisKeys.teams(gameId), secondTeamId)).toBe(
        1
      )
      expect(
        await redis.sismember(
          redisKeys.teamNames(gameId),
          sourceTeam.normalized_name!
        )
      ).toBe(1)
      expect(
        await redis.sismember(
          redisKeys.teamColors(gameId),
          sourceTeam.color!.toLowerCase()
        )
      ).toBe(1)
    })
  })

  test.describe("When a player switches teams", () => {
    let gameId: string
    let roomSession: APIRequestContext
    let playerSession: APIRequestContext
    let playerId: string
    let firstTeamId: string
    let secondTeamId: string
    let redis: ReturnType<typeof createTrackedRedisClient>
    let firstTeam: Record<string, string>

    test.beforeEach(async ({ playwright }) => {
      const fixture = await gameSessionCreate(playwright)
      gameId = fixture.gameId
      roomSession = track(fixture.session)
      ;[playerSession] = await createPlayerSessions(playwright, roomSession, 1)
      firstTeamId = (await teamCreate(roomSession, gameId)).teamId
      secondTeamId = (await teamCreate(roomSession, gameId)).teamId
      redis = createTrackedRedisClient()
      firstTeam = await redis.hgetall(redisKeys.team(gameId, firstTeamId))
      playerId = (await playerClaim(playerSession!, gameId, "Alice")).playerId
      expect(
        (
          await playerSession!.post(teamPlayersPath(gameId, firstTeamId))
        ).status()
      ).toBe(200)
      expect((await playerSession!.post(readyPath(gameId))).status()).toBe(200)
    })

    test.describe("when the player switches from their only member team", () => {
      let revisionBeforeSwitch: number
      let assignmentStatus: number
      let assignmentBody: unknown
      let state: Awaited<ReturnType<typeof gameRead>>

      test.beforeEach(async () => {
        revisionBeforeSwitch = (await gameRead(roomSession, gameId)).revision
        const assignment = await playerSession!.post(
          teamPlayersPath(gameId, secondTeamId)
        )
        assignmentStatus = assignment.status()
        assignmentBody = await assignment.json()
        state = await gameRead(roomSession, gameId)
      })

      test("assigns the player to the destination and resets readiness", () => {
        expect(assignmentStatus).toBe(200)
        expect(assignmentBody).toMatchObject({
          playerId,
          teamId: secondTeamId,
          ready: false,
        })
        expect(state.revision).toBe(revisionBeforeSwitch + 1)
        expect(
          state.teams.find(
            ({ teamId }: { teamId: string }) => teamId === secondTeamId
          )?.players
        ).toEqual([expect.objectContaining({ playerId, ready: false })])
      })

      test("deletes the empty old team and releases its reservations", async () => {
        expect(assignmentStatus).toBe(200)
        expect(
          state.teams.find(
            ({ teamId }: { teamId: string }) => teamId === firstTeamId
          )
        ).toBeUndefined()
        expect(await redis.exists(redisKeys.team(gameId, firstTeamId))).toBe(0)
        expect(
          await redis.exists(redisKeys.teamPlayers(gameId, firstTeamId))
        ).toBe(0)
        expect(
          await redis.sismember(redisKeys.teams(gameId), firstTeamId)
        ).toBe(0)
        expect(
          await redis.sismember(
            redisKeys.teamNames(gameId),
            firstTeam.normalized_name!
          )
        ).toBe(0)
        expect(
          await redis.sismember(
            redisKeys.teamColors(gameId),
            firstTeam.color!.toLowerCase()
          )
        ).toBe(0)
      })
    })

    test.describe("when the old team has a legacy Unicode name", () => {
      let responseStatus: number
      let state: Awaited<ReturnType<typeof gameRead>>

      test.beforeEach(async () => {
        await redis.hset(
          redisKeys.team(gameId, firstTeamId),
          "name",
          "NORTH\u00a0STAR"
        )
        await redis.hdel(redisKeys.team(gameId, firstTeamId), "normalized_name")
        await redis.srem(
          redisKeys.teamNames(gameId),
          firstTeam.normalized_name!
        )
        await redis.sadd(redisKeys.teamNames(gameId), "north star")

        const response = await playerSession!.post(
          teamPlayersPath(gameId, secondTeamId)
        )
        responseStatus = response.status()
        state = await gameRead(roomSession, gameId)
      })

      test("deletes the team and releases its canonical reservations", async () => {
        expect(responseStatus).toBe(200)
        expect(
          state.teams.find(
            ({ teamId }: { teamId: string }) => teamId === firstTeamId
          )
        ).toBeUndefined()
        expect(await redis.exists(redisKeys.team(gameId, firstTeamId))).toBe(0)
        expect(
          await redis.exists(redisKeys.teamPlayers(gameId, firstTeamId))
        ).toBe(0)
        expect(
          await redis.sismember(redisKeys.teams(gameId), firstTeamId)
        ).toBe(0)
        expect(
          await redis.sismember(redisKeys.teamNames(gameId), "north star")
        ).toBe(0)
        expect(
          await redis.sismember(
            redisKeys.teamColors(gameId),
            firstTeam.color!.toLowerCase()
          )
        ).toBe(0)
      })
    })

    test("preserves the old team when another member remains", async ({
      playwright,
    }) => {
      const remainingPlayerSession = (
        await createPlayerSessions(playwright, roomSession, 1)
      )[0]!
      const remainingPlayerId = (
        await playerClaim(remainingPlayerSession, gameId, "Bob")
      ).playerId
      expect(
        (
          await remainingPlayerSession.post(
            teamPlayersPath(gameId, firstTeamId)
          )
        ).status()
      ).toBe(200)
      const revisionBeforeSwitch = (await gameRead(roomSession, gameId))
        .revision

      const response = await playerSession!.post(
        teamPlayersPath(gameId, secondTeamId)
      )

      expect(response.status()).toBe(200)
      const state = await gameRead(roomSession, gameId)
      expect(state.revision).toBe(revisionBeforeSwitch + 1)
      expect(
        state.teams.find(
          ({ teamId }: { teamId: string }) => teamId === firstTeamId
        )?.players
      ).toEqual([expect.objectContaining({ playerId: remainingPlayerId })])
      expect(await redis.exists(redisKeys.team(gameId, firstTeamId))).toBe(1)
      expect(await redis.sismember(redisKeys.teams(gameId), firstTeamId)).toBe(
        1
      )
      expect(
        await redis.sismember(
          redisKeys.teamNames(gameId),
          firstTeam.normalized_name!
        )
      ).toBe(1)
      expect(
        await redis.sismember(
          redisKeys.teamColors(gameId),
          firstTeam.color!.toLowerCase()
        )
      ).toBe(1)
    })
  })

  test.describe("Idempotent team assignment", () => {
    let gameId: string
    let session: APIRequestContext
    let teamId: string

    test.beforeEach(async ({ playwright }) => {
      const fixture = await gameSessionCreate(playwright)
      gameId = fixture.gameId
      session = track(fixture.session)
      teamId = (await teamCreate(session, gameId)).teamId
      const { playerId } = await playerClaim(session, gameId)
      expect(PlayerIdSchema.safeParse(playerId).success).toBe(true)
      expect(
        (await session.post(teamPlayersPath(gameId, teamId))).status()
      ).toBe(200)
    })

    test("does not mutate or publish when the player joins the same team again", async () => {
      const before = await gameRead(session, gameId)
      const subscriber = await createTrackedSubscriber(gameId)

      const response = await session.post(teamPlayersPath(gameId, teamId))

      expect(response.status()).toBe(200)
      expect(await response.json()).toMatchObject({ teamId })
      expect(await gameRead(session, gameId)).toEqual(before)
      expect(await subscriber.hasMessageAfterPing()).toBe(false)
    })
  })

  test.describe("When an unassigned player uses team-only operations", () => {
    let gameId: string
    let session: APIRequestContext
    let redis: ReturnType<typeof createTrackedRedisClient>
    let otherTeamId: string
    let otherTeam: Record<string, string>
    let revisionBeforeOperations: number

    test.beforeEach(async ({ playwright }) => {
      const fixture = await gameSessionCreate(playwright)
      gameId = fixture.gameId
      session = track(fixture.session)
      otherTeamId = (await teamCreate(session, gameId)).teamId
      redis = createTrackedRedisClient()
      otherTeam = await redis.hgetall(redisKeys.team(gameId, otherTeamId))
      const claim = await session.post(playerPath(gameId), {
        data: TEST_FIXTURES.player,
      })
      expect(claim.status()).toBe(201)
      revisionBeforeOperations = (await gameRead(session, gameId)).revision
    })

    test("cannot mark themselves ready", async () => {
      const response = await session.post(readyPath(gameId))

      expect(response.status()).toBe(409)
      expect(await response.json()).toMatchObject({
        error: ApiErrorCode.PLAYER_NOT_ASSIGNED,
      })
      expect((await gameRead(session, gameId)).revision).toBe(
        revisionBeforeOperations
      )
    })

    test("does not delete another team's empty team on a no-op leave", async () => {
      const response = await session.delete(
        teamPlayersPath(gameId, otherTeamId)
      )

      expect(response.status()).toBe(200)
      expect(await response.json()).toMatchObject({ teamId: null })
      expect(await gameRead(session, gameId)).toMatchObject({
        revision: revisionBeforeOperations,
        unassignedPlayers: [{ name: TEST_FIXTURES.player.name }],
        teams: [{ teamId: otherTeamId, players: [] }],
      })
      expect(await redis.exists(redisKeys.team(gameId, otherTeamId))).toBe(1)
      expect(await redis.sismember(redisKeys.teams(gameId), otherTeamId)).toBe(
        1
      )
      expect(
        await redis.sismember(
          redisKeys.teamNames(gameId),
          otherTeam.normalized_name!
        )
      ).toBe(1)
      expect(
        await redis.sismember(
          redisKeys.teamColors(gameId),
          otherTeam.color!.toLowerCase()
        )
      ).toBe(1)
    })
  })

  test.describe("When a player leaves their team", () => {
    let gameId: string
    let session: APIRequestContext
    let teamId: string
    let playerId: string

    test.beforeEach(async ({ playwright }) => {
      const fixture = await gameSessionCreate(playwright)
      gameId = fixture.gameId
      session = track(fixture.session)
      teamId = (await teamCreate(session, gameId)).teamId
      playerId = (await playerClaim(session, gameId)).playerId
      expect(
        (await session.post(teamPlayersPath(gameId, teamId))).status()
      ).toBe(200)
      expect((await session.post(readyPath(gameId))).status()).toBe(200)
    })

    test("unassigns the player and preserves the name claim", async () => {
      const revisionBeforeLeave = (await gameRead(session, gameId)).revision

      const response = await session.delete(teamPlayersPath(gameId, teamId))

      expect(response.status()).toBe(200)
      expect(await response.json()).toMatchObject({
        playerId,
        teamId: null,
        ready: false,
      })
      const state = await gameRead(session, gameId)
      expect(state.revision).toBe(revisionBeforeLeave + 1)
      expect(state.teams).toEqual([])
      expect(state.unassignedPlayers).toEqual([
        {
          playerId,
          name: TEST_FIXTURES.player.name,
          ready: false,
        },
      ])
    })
  })

  test.describe("When a team with ready players is deleted", () => {
    let gameId: string
    let session: APIRequestContext
    let teamId: string

    test.beforeEach(async ({ playwright }) => {
      const fixture = await gameSessionCreate(playwright)
      gameId = fixture.gameId
      session = track(fixture.session)
      const [firstPlayerSession, secondPlayerSession] =
        await createPlayerSessions(playwright, session, 2)
      teamId = (await teamCreate(session, gameId)).teamId

      await claimPlayers([firstPlayerSession!, secondPlayerSession!], gameId, [
        "Alice",
        "Bob",
      ])
      for (const playerSession of [firstPlayerSession!, secondPlayerSession!]) {
        expect(
          (await playerSession.post(teamPlayersPath(gameId, teamId))).status()
        ).toBe(200)
        expect((await playerSession.post(readyPath(gameId))).status()).toBe(200)
      }
    })

    test("returns the players to the lobby unassigned and not ready", async () => {
      const response = await session.delete(teamPath(gameId, teamId))

      expect(response.status()).toBe(200)
      const game = await gameRead(session, gameId)
      expect(game.teams).toEqual([])
      expect(game.unassignedPlayers).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ name: "Alice", ready: false }),
          expect.objectContaining({ name: "Bob", ready: false }),
        ])
      )
    })
  })
  test.describe("When an approval is submitted for a removal vote", () => {
    let scenario: Awaited<ReturnType<typeof createFourPlayerVoteScenario>>

    test.beforeEach(async ({ playwright }) => {
      scenario = await createFourPlayerVoteScenario(playwright)
    })

    test("counts the caller's repeated approval only once", async () => {
      const { callerSession, roomSession, gameId, targetPlayerId } = scenario
      const path = removeVotePath(gameId, targetPlayerId)
      const callerIdentity = await callerSession
        .get(`${playerPath(gameId)}/me`)
        .then((response) => response.json())
      await teamCreate(callerSession, gameId)
      expect((await callerSession.post(readyPath(gameId))).status()).toBe(200)
      const before = await gameRead(roomSession, gameId)
      const redis = createTrackedRedisClient()
      const subscriber = await createTrackedSubscriber(gameId)

      const firstApproval = await callerSession.post(path)
      expect(firstApproval.status()).toBe(200)
      expect(await firstApproval.json()).toMatchObject({
        approvals: 1,
        requiredApprovals: 3,
        pending: true,
        approved: true,
      })
      expect(await gameRead(roomSession, gameId)).toEqual(before)
      expect(
        await redis.hget(
          redisKeys.gamePlayer(gameId, callerIdentity.playerId),
          "ready"
        )
      ).toBe("1")

      const repeatedApproval = await callerSession.post(path)
      expect(repeatedApproval.status()).toBe(200)
      expect(await repeatedApproval.json()).toMatchObject({
        approvals: 1,
        requiredApprovals: 3,
        pending: true,
        approved: true,
      })
      expect(await gameRead(roomSession, gameId)).toEqual(before)
      expect(
        await redis.hget(
          redisKeys.gamePlayer(gameId, callerIdentity.playerId),
          "ready"
        )
      ).toBe("1")
      expect(await subscriber.hasMessageAfterPing()).toBe(false)
    })

    test("returns caller-specific approval status without a shared tally", async () => {
      const { callerSession, anotherSession, gameId, targetPlayerId } = scenario
      const path = removeVotePath(gameId, targetPlayerId)
      expect((await callerSession.post(path)).status()).toBe(200)

      const callerStatus = await callerSession.get(path)
      expect(callerStatus.status()).toBe(200)
      expect(callerStatus.headers()["cache-control"]).toContain("no-store")
      expect(await callerStatus.json()).toEqual({
        targetPlayerId,
        pending: true,
        approved: true,
      })

      const otherStatus = await anotherSession.get(path)
      expect(otherStatus.status()).toBe(200)
      expect(await otherStatus.json()).toEqual({
        targetPlayerId,
        pending: true,
        approved: false,
      })
    })

    test("returns no vote and no approval before any player approves", async () => {
      const { callerSession, gameId, targetPlayerId } = scenario
      const response = await callerSession.get(
        removeVotePath(gameId, targetPlayerId)
      )

      expect(response.status()).toBe(200)
      expect(await response.json()).toEqual({
        targetPlayerId,
        pending: false,
        approved: false,
      })
    })

    test("requires a player identity in addition to room access", async () => {
      const { roomSession, gameId, targetPlayerId } = scenario
      const response = await roomSession.get(
        removeVotePath(gameId, targetPlayerId)
      )

      expect(response.status()).toBe(401)
      expect(await response.json()).toMatchObject({
        error: ApiErrorCode.UNAUTHORIZED,
      })
    })

    test("reports inconsistent vote records as an internal error", async () => {
      const { callerSession, anotherSession, gameId, targetPlayerId } = scenario
      const path = removeVotePath(gameId, targetPlayerId)
      expect((await callerSession.post(path)).status()).toBe(200)

      const redis = createTrackedRedisClient()
      const approvalsKey = redisKeys.removePlayerVoteApprovals(
        gameId,
        targetPlayerId
      )
      await redis.del(approvalsKey)
      await redis.set(approvalsKey, TEST_FIXTURES.redis.wrongTypeValue)

      const response = await anotherSession.get(path)
      expect(response.status()).toBe(500)
      expect(await response.json()).toMatchObject({
        error: ApiErrorCode.INTERNAL_SERVER_ERROR,
      })
    })
  })

  test.describe("When an approved removal vote is pending", () => {
    let scenario: Awaited<ReturnType<typeof createFourPlayerVoteScenario>>

    test.beforeEach(async ({ playwright }) => {
      scenario = await createFourPlayerVoteScenario(playwright)
      const { callerSession, gameId, targetPlayerId } = scenario
      const response = await callerSession.post(
        removeVotePath(gameId, targetPlayerId)
      )
      expect(response.status()).toBe(200)
    })

    test("expires approvals after five minutes", async () => {
      const { gameId, targetPlayerId } = scenario
      const redis = createTrackedRedisClient()
      const voteTtl = await redis.ttl(
        redisKeys.removePlayerVote(gameId, targetPlayerId)
      )
      const approvalsTtl = await redis.ttl(
        redisKeys.removePlayerVoteApprovals(gameId, targetPlayerId)
      )
      expect(voteTtl).toBeGreaterThan(0)
      expect(voteTtl).toBeLessThanOrEqual(300)
      expect(approvalsTtl).toBeGreaterThan(0)
      expect(approvalsTtl).toBeLessThanOrEqual(300)
    })

    test("refreshes the vote expiry when another player approves", async () => {
      const { anotherSession, gameId, targetPlayerId } = scenario
      const path = removeVotePath(gameId, targetPlayerId)
      const redis = createTrackedRedisClient()
      await redis.expire(
        redisKeys.removePlayerVote(gameId, targetPlayerId),
        100
      )
      await redis.expire(
        redisKeys.removePlayerVoteApprovals(gameId, targetPlayerId),
        100
      )

      const approval = await anotherSession.post(path)
      expect(approval.status()).toBe(200)
      expect(
        await redis.ttl(redisKeys.removePlayerVote(gameId, targetPlayerId))
      ).toBeGreaterThan(200)
      expect(
        await redis.ttl(
          redisKeys.removePlayerVoteApprovals(gameId, targetPlayerId)
        )
      ).toBeGreaterThan(200)
    })

    test("does not refresh vote or approval TTL when reading status", async () => {
      const { callerSession, gameId, targetPlayerId } = scenario
      const voteTtlSeconds = 120
      const approvalsTtlSeconds = 120
      const redis = createTrackedRedisClient()
      const voteKey = redisKeys.removePlayerVote(gameId, targetPlayerId)
      const approvalsKey = redisKeys.removePlayerVoteApprovals(
        gameId,
        targetPlayerId
      )
      await redis.expire(voteKey, voteTtlSeconds)
      await redis.expire(approvalsKey, approvalsTtlSeconds)

      const response = await callerSession.get(
        removeVotePath(gameId, targetPlayerId)
      )
      expect(response.status()).toBe(200)
      expect(await response.json()).toMatchObject({
        targetPlayerId,
        pending: true,
        approved: true,
      })

      const voteTtlAfter = await redis.ttl(voteKey)
      const approvalsTtlAfter = await redis.ttl(approvalsKey)
      expect(voteTtlAfter).toBeGreaterThan(0)
      expect(approvalsTtlAfter).toBeGreaterThan(0)
      expect(voteTtlAfter).toBeLessThanOrEqual(voteTtlSeconds)
      expect(approvalsTtlAfter).toBeLessThanOrEqual(approvalsTtlSeconds)
    })

    test("allows a new vote after the previous vote expires", async () => {
      const { anotherSession, gameId, targetPlayerId } = scenario
      const path = removeVotePath(gameId, targetPlayerId)
      const redis = createTrackedRedisClient()
      await redis.expire(redisKeys.removePlayerVote(gameId, targetPlayerId), 1)
      await redis.expire(
        redisKeys.removePlayerVoteApprovals(gameId, targetPlayerId),
        1
      )
      await expect
        .poll(() =>
          redis.exists(redisKeys.removePlayerVote(gameId, targetPlayerId))
        )
        .toBe(0)
      expect(
        await redis.exists(
          redisKeys.removePlayerVoteApprovals(gameId, targetPlayerId)
        )
      ).toBe(0)
      const retry = await anotherSession.post(path)
      expect(retry.status()).toBe(200)
      expect(await retry.json()).toMatchObject({
        targetPlayerId,
        approvals: 1,
        requiredApprovals: 3,
        pending: true,
      })
    })

    test("reports no pending vote after expiry", async () => {
      const { callerSession, gameId, targetPlayerId } = scenario
      const redis = createTrackedRedisClient()
      const voteKey = redisKeys.removePlayerVote(gameId, targetPlayerId)
      const approvalsKey = redisKeys.removePlayerVoteApprovals(
        gameId,
        targetPlayerId
      )
      await redis.expire(voteKey, 1)
      await redis.expire(approvalsKey, 1)
      await expect.poll(() => redis.exists(voteKey)).toBe(0)
      await expect.poll(() => redis.exists(approvalsKey)).toBe(0)

      const response = await callerSession.get(
        removeVotePath(gameId, targetPlayerId)
      )
      expect(response.status()).toBe(200)
      expect(await response.json()).toEqual({
        targetPlayerId,
        pending: false,
        approved: false,
      })
    })
  })

  test.describe("When an approval is cancelled", () => {
    let scenario: Awaited<ReturnType<typeof createFourPlayerVoteScenario>>

    test.beforeEach(async ({ playwright }) => {
      scenario = await createFourPlayerVoteScenario(playwright)
      const { callerSession, anotherSession, gameId, targetPlayerId } = scenario
      const path = removeVotePath(gameId, targetPlayerId)
      expect((await callerSession.post(path)).status()).toBe(200)
      expect((await anotherSession.post(path)).status()).toBe(200)
    })

    test("removes only the caller's approval", async () => {
      const { callerSession, fourthSession, gameId, targetPlayerId } = scenario
      const path = removeVotePath(gameId, targetPlayerId)
      const cancellation = await callerSession.delete(path)
      expect(cancellation.status()).toBe(200)
      expect(await cancellation.json()).toMatchObject({
        pending: true,
        approved: false,
      })

      const status = await callerSession.get(path)
      expect(status.status()).toBe(200)
      expect(await status.json()).toMatchObject({
        targetPlayerId,
        pending: true,
        approved: false,
      })

      const nextApproval = await fourthSession.post(path)
      expect(nextApproval.status()).toBe(200)
      expect(await nextApproval.json()).toMatchObject({
        approvals: 2,
        requiredApprovals: 3,
        pending: true,
      })
    })
  })

  test.describe("When cancelling a removal vote with no approvals", () => {
    let scenario: Awaited<ReturnType<typeof createFourPlayerVoteScenario>>

    test.beforeEach(async ({ playwright }) => {
      scenario = await createFourPlayerVoteScenario(playwright)
    })

    test("leaves the vote absent", async () => {
      const { callerSession, gameId, targetPlayerId } = scenario
      const response = await callerSession.delete(
        removeVotePath(gameId, targetPlayerId)
      )

      expect(response.status()).toBe(200)
      expect(await response.json()).toMatchObject({
        targetPlayerId,
        pending: false,
        approved: false,
      })
    })

    test("reports no pending vote after cancelling the final approval", async () => {
      const { callerSession, gameId, targetPlayerId } = scenario
      const path = removeVotePath(gameId, targetPlayerId)
      const approval = await callerSession.post(path)
      expect(approval.status()).toBe(200)

      const cancellation = await callerSession.delete(path)
      expect(cancellation.status()).toBe(200)
      expect(await cancellation.json()).toMatchObject({
        pending: false,
        approved: false,
      })

      const status = await callerSession.get(path)
      expect(status.status()).toBe(200)
      expect(await status.json()).toEqual({
        targetPlayerId,
        pending: false,
        approved: false,
      })
    })
  })

  test.describe("When a removal vote targets an invalid player", () => {
    let scenario: Awaited<ReturnType<typeof createFourPlayerVoteScenario>>

    test.beforeEach(async ({ playwright }) => {
      scenario = await createFourPlayerVoteScenario(playwright)
    })

    test("does not allow a player to approve their own removal", async () => {
      const { targetSession, gameId, targetPlayerId } = scenario
      const response = await targetSession.post(
        removeVotePath(gameId, targetPlayerId)
      )

      expect(response.status()).toBe(409)
      expect(await response.json()).toMatchObject({
        error: ApiErrorCode.CANNOT_REMOVE_SELF,
      })
    })

    test("returns player not found for a missing target", async () => {
      const { callerSession, gameId, roomSession } = scenario
      const before = await gameRead(roomSession, gameId)

      const response = await callerSession.post(
        removeVotePath(gameId, "000000000000000000000000")
      )

      expect(response.status()).toBe(404)
      expect(await response.json()).toMatchObject({
        error: ApiErrorCode.PLAYER_NOT_FOUND,
      })
      expect(await gameRead(roomSession, gameId)).toEqual(before)
    })

    test("returns player not found when reading a missing target's vote", async () => {
      const { callerSession, gameId } = scenario
      const response = await callerSession.get(
        removeVotePath(gameId, "000000000000000000000000")
      )

      expect(response.status()).toBe(404)
      expect(await response.json()).toMatchObject({
        error: ApiErrorCode.PLAYER_NOT_FOUND,
      })
    })
  })

  test.describe("When a voter leaves during another player's removal vote", () => {
    let scenario: Awaited<ReturnType<typeof createFourPlayerVoteScenario>>

    test.beforeEach(async ({ playwright }) => {
      scenario = await createFourPlayerVoteScenario(playwright)
      const { callerSession, anotherSession, gameId, targetPlayerId } = scenario
      const path = removeVotePath(gameId, targetPlayerId)
      expect((await callerSession.post(path)).status()).toBe(200)
      expect((await anotherSession.post(path)).status()).toBe(200)
    })

    test("removes the departed player's approval from the pending vote", async () => {
      const {
        callerSession,
        anotherSession,
        fourthSession,
        gameId,
        targetPlayerId,
        anotherPlayerId,
      } = scenario
      const redis = createTrackedRedisClient()
      const path = removeVotePath(gameId, targetPlayerId)

      const departure = await callerSession.delete(playerPath(gameId))
      expect(departure.status()).toBe(200)
      expect(
        await redis.smembers(
          redisKeys.removePlayerVoteApprovals(gameId, targetPlayerId)
        )
      ).toEqual([anotherPlayerId])

      const updatedApproval = await anotherSession.post(path)
      expect(updatedApproval.status()).toBe(200)
      expect(await updatedApproval.json()).toMatchObject({
        approvals: 1,
        requiredApprovals: 2,
        pending: true,
      })

      const finalApproval = await fourthSession.post(path)
      expect(finalApproval.status()).toBe(200)
      expect(await finalApproval.json()).toMatchObject({
        targetPlayerId,
        approvals: 0,
        requiredApprovals: 0,
        pending: false,
        removed: true,
      })
    })
  })

  test.describe("When a new player joins during a pending removal vote", () => {
    let gameId: string
    let roomSession: APIRequestContext
    let playerSessions: APIRequestContext[]
    let targetPlayerId: string

    test.beforeEach(async ({ playwright }) => {
      const fixture = await gameSessionCreate(
        playwright,
        GAME_WITH_FOUR_PLAYERS
      )
      gameId = fixture.gameId
      roomSession = track(fixture.session)
      playerSessions = await createPlayerSessions(playwright, roomSession, 3)
      targetPlayerId = (await playerClaim(playerSessions[0]!, gameId, "Alice"))
        .playerId
      await playerClaim(playerSessions[1]!, gameId, "Bob")
      await playerClaim(playerSessions[2]!, gameId, "Cara")
    })

    test("requires the new player to approve before removal", async ({
      playwright,
    }) => {
      const path = removeVotePath(gameId, targetPlayerId)
      const firstApproval = await playerSessions[1]!.post(path)
      expect(firstApproval.status()).toBe(200)
      expect(await firstApproval.json()).toMatchObject({
        approvals: 1,
        requiredApprovals: 2,
      })

      const newPlayerSession = track(
        await createPlayerApiContext(playwright, roomSession)
      )
      await playerClaim(newPlayerSession, gameId, "Dan")

      const secondApproval = await playerSessions[2]!.post(path)
      expect(secondApproval.status()).toBe(200)
      expect(await secondApproval.json()).toMatchObject({
        approvals: 2,
        requiredApprovals: 3,
        pending: true,
      })

      const finalApproval = await newPlayerSession.post(path)
      expect(finalApproval.status()).toBe(200)
      expect(await finalApproval.json()).toMatchObject({
        targetPlayerId,
        approvals: 0,
        requiredApprovals: 0,
        pending: false,
        removed: true,
      })
    })
  })

  test.describe("When a removal vote removes players", () => {
    let gameId: string
    let roomSession: APIRequestContext
    let playerSessions: APIRequestContext[]
    let playerIds: Record<string, string>
    let firstTeamId: string
    let secondTeamId: string
    let redis: ReturnType<typeof createTrackedRedisClient>
    let revisionBeforeRemoval: number

    test.beforeEach(async ({ playwright }) => {
      const fixture = await gameSessionCreate(
        playwright,
        GAME_WITH_FOUR_PLAYERS
      )
      gameId = fixture.gameId
      roomSession = track(fixture.session)
      playerSessions = await createPlayerSessions(playwright, roomSession, 4)
      firstTeamId = (await teamCreate(roomSession, gameId)).teamId
      secondTeamId = (await teamCreate(roomSession, gameId)).teamId
      const names = ["Alice", "Bob", "Cara", "Dan"]
      playerIds = Object.fromEntries(
        await Promise.all(
          playerSessions.map(async (session, index) => {
            const player = await playerClaim(session, gameId, names[index]!)
            return [names[index]!, player.playerId]
          })
        )
      )

      for (const [playerName, teamId] of [
        ["Alice", firstTeamId],
        ["Cara", firstTeamId],
        ["Bob", secondTeamId],
        ["Dan", secondTeamId],
      ] as const) {
        const playerIndex = names.indexOf(playerName)
        expect(
          (
            await playerSessions[playerIndex]!.post(
              teamPlayersPath(gameId, teamId)
            )
          ).status()
        ).toBe(200)
        expect(
          (await playerSessions[playerIndex]!.post(readyPath(gameId))).status()
        ).toBe(200)
      }

      for (const [voterIndex, targetName] of [
        [1, "Alice"],
        [2, "Alice"],
        [2, "Bob"],
        [3, "Bob"],
      ] as const) {
        expect(
          (
            await playerSessions[voterIndex]!.post(
              removeVotePath(gameId, playerIds[targetName]!)
            )
          ).status()
        ).toBe(200)
      }

      redis = createTrackedRedisClient()
      revisionBeforeRemoval = (await gameRead(roomSession, gameId)).revision
    })

    test("keeps ready state and publishes nothing while an approval is pending", async () => {
      const before = await gameRead(roomSession, gameId)
      const subscriber = await createTrackedSubscriber(gameId)

      const response = await playerSessions[3]!.post(
        removeVotePath(gameId, playerIds.Cara!)
      )

      expect(response.status()).toBe(200)
      expect(await response.json()).toMatchObject({
        approvals: 1,
        requiredApprovals: 3,
        pending: true,
        removed: false,
      })
      expect(await gameRead(roomSession, gameId)).toEqual(before)
      for (const playerId of Object.values(playerIds)) {
        expect(
          await redis.hget(redisKeys.gamePlayer(gameId, playerId), "ready")
        ).toBe("1")
      }
      expect(await subscriber.hasMessageAfterPing()).toBe(false)
    })

    test("resets readiness when approval removes one player", async ({
      playwright,
    }) => {
      const fixture = await gameSessionCreate(
        playwright,
        GAME_WITH_THREE_PLAYERS
      )
      const isolatedGameId = fixture.gameId
      const isolatedRoomSession = track(fixture.session)
      const isolatedPlayerSessions = await createPlayerSessions(
        playwright,
        isolatedRoomSession,
        3
      )
      const firstTeamId = (
        await teamCreate(isolatedRoomSession, isolatedGameId)
      ).teamId
      const names = ["Alice", "Bob", "Cara"]
      const isolatedPlayerIds = Object.fromEntries(
        await Promise.all(
          isolatedPlayerSessions.map(async (session, index) => {
            const player = await playerClaim(
              session,
              isolatedGameId,
              names[index]!
            )
            return [names[index]!, player.playerId]
          })
        )
      )
      for (const [index, teamId] of [
        [0, firstTeamId],
        [1, firstTeamId],
      ] as const) {
        expect(
          (
            await isolatedPlayerSessions[index]!.post(
              teamPlayersPath(isolatedGameId, teamId)
            )
          ).status()
        ).toBe(200)
        expect(
          (
            await isolatedPlayerSessions[index]!.post(readyPath(isolatedGameId))
          ).status()
        ).toBe(200)
      }
      const redis = createTrackedRedisClient()
      await redis.hset(
        redisKeys.gamePlayer(isolatedGameId, isolatedPlayerIds.Cara!),
        "ready",
        "1"
      )
      const targetPlayerId = isolatedPlayerIds.Alice!
      const path = removeVotePath(isolatedGameId, targetPlayerId)
      expect((await isolatedPlayerSessions[1]!.post(path)).status()).toBe(200)
      const finalApproval = await isolatedPlayerSessions[2]!.post(path)
      expect(finalApproval.status()).toBe(200)
      expect(await finalApproval.json()).toMatchObject({
        targetPlayerId,
        pending: false,
        removed: true,
      })

      const state = (await gameRead(
        isolatedRoomSession,
        isolatedGameId
      )) as GameReadResponse
      expect(
        state.teams
          .flatMap((team: TeamState) => team.players)
          .map(({ playerId }) => playerId)
      ).not.toContain(targetPlayerId)
      expect(state.unassignedPlayers).toEqual([
        expect.objectContaining({
          playerId: isolatedPlayerIds.Cara,
          ready: false,
        }),
      ])
      expect(
        Object.values(isolatedPlayerIds).filter((playerId) =>
          state.teams.some((team: TeamState) =>
            team.players.some((player) => player.playerId === playerId)
          )
        )
      ).toHaveLength(1)
      expect(state.teams).toEqual([
        expect.objectContaining({
          teamId: firstTeamId,
          players: [
            expect.objectContaining({
              playerId: isolatedPlayerIds.Bob,
              ready: false,
            }),
          ],
        }),
      ])
      expect(
        await redis.hget(
          redisKeys.gamePlayer(isolatedGameId, isolatedPlayerIds.Cara!),
          "ready"
        )
      ).toBe("0")
    })

    test("resets readiness once when approval reevaluation removes multiple players", async () => {
      const subscriber = await createTrackedSubscriber(gameId)

      const response = await playerSessions[3]!.post(
        removeVotePath(gameId, playerIds.Alice!)
      )

      expect(response.status()).toBe(200)
      expect(await response.json()).toMatchObject({
        targetPlayerId: playerIds.Alice,
        approvals: 0,
        requiredApprovals: 0,
        pending: false,
        removed: true,
      })
      const state = await gameRead(roomSession, gameId)
      expect(state.revision).toBe(revisionBeforeRemoval + 1)
      expect(state.teams).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            teamId: firstTeamId,
            players: [
              expect.objectContaining({
                playerId: playerIds.Cara,
                ready: false,
              }),
            ],
          }),
          expect.objectContaining({
            teamId: secondTeamId,
            players: [
              expect.objectContaining({
                playerId: playerIds.Dan,
                ready: false,
              }),
            ],
          }),
        ])
      )
      for (const playerName of ["Alice", "Bob"]) {
        const playerId = playerIds[playerName]!
        expect(
          await redis.hgetall(redisKeys.gamePlayer(gameId, playerId))
        ).toEqual({})
        expect(await redis.sismember(redisKeys.players(gameId), playerId)).toBe(
          0
        )
      }
      expect(
        await redis.hget(redisKeys.gamePlayer(gameId, playerIds.Cara!), "ready")
      ).toBe("0")
      expect(
        await redis.hget(redisKeys.gamePlayer(gameId, playerIds.Dan!), "ready")
      ).toBe("0")
      expect(await subscriber.nextMessage()).toEqual({
        type: GameEventType.STATE_CHANGED,
        data: state,
      })
      expect(await subscriber.hasMessageAfterPing()).toBe(false)
    })

    test("rejects malformed readiness without partially approving removal", async () => {
      const invalidPlayerKey = redisKeys.gamePlayer(gameId, playerIds.Dan!)
      await redis.hset(invalidPlayerKey, "ready", "invalid")
      const invalidPlayerBefore = await redis.hgetall(invalidPlayerKey)
      const revisionBefore = await redis.hget(
        redisKeys.game(gameId),
        "revision"
      )
      const approvalsKey = redisKeys.removePlayerVoteApprovals(
        gameId,
        playerIds.Alice!
      )
      const approvalsBefore = await redis.smembers(approvalsKey)
      const subscriber = await createTrackedSubscriber(gameId)

      const response = await playerSessions[3]!.post(
        removeVotePath(gameId, playerIds.Alice!)
      )

      expect(response.status()).toBe(500)
      expect(await response.json()).toMatchObject({
        error: ApiErrorCode.INTERNAL_SERVER_ERROR,
      })
      expect(await redis.hgetall(invalidPlayerKey)).toEqual(invalidPlayerBefore)
      expect(await redis.hget(redisKeys.game(gameId), "revision")).toBe(
        revisionBefore
      )
      expect(await redis.smembers(approvalsKey)).toEqual(approvalsBefore)
      expect(await subscriber.hasMessageAfterPing()).toBe(false)
    })
  })

  test.describe("When only one other player must approve a removal vote", () => {
    let gameId: string
    let roomSession: APIRequestContext
    let targetSession: APIRequestContext
    let approverSession: APIRequestContext
    let targetPlayerId: string

    test.beforeEach(async ({ playwright }) => {
      const fixture = await gameSessionCreate(playwright)
      gameId = fixture.gameId
      roomSession = track(fixture.session)
      ;[targetSession, approverSession] = await createPlayerSessions(
        playwright,
        roomSession,
        2
      )
      targetPlayerId = (await playerClaim(targetSession!, gameId, "Alice"))
        .playerId
      await playerClaim(approverSession!, gameId, "Bob")
    })

    test("removes the target immediately and releases their name", async ({
      playwright,
    }) => {
      const response = await approverSession!.post(
        removeVotePath(gameId, targetPlayerId)
      )

      expect(response.status()).toBe(200)
      expect(await response.json()).toMatchObject({
        targetPlayerId,
        approvals: 0,
        requiredApprovals: 0,
        pending: false,
        removed: true,
      })
      expect(await gameRead(roomSession, gameId)).toMatchObject({
        unassignedPlayers: [{ name: "Bob" }],
      })
      const staleTargetRequest = await targetSession!.post(readyPath(gameId))
      expect(staleTargetRequest.status()).toBe(401)
      expect(await staleTargetRequest.json()).toMatchObject({
        error: ApiErrorCode.UNAUTHORIZED,
      })

      const replacementSession = track(
        await createPlayerApiContext(playwright, roomSession)
      )
      const reclaimedName = await replacementSession.post(playerPath(gameId), {
        data: { name: "Alice" },
      })
      expect(reclaimedName.status()).toBe(201)
    })

    test("returns player not found for status after target removal", async () => {
      const path = removeVotePath(gameId, targetPlayerId)
      const approval = await approverSession!.post(path)
      expect(approval.status()).toBe(200)
      expect(await approval.json()).toMatchObject({ removed: true })

      const status = await approverSession!.get(path)
      expect(status.status()).toBe(404)
      expect(await status.json()).toMatchObject({
        error: ApiErrorCode.PLAYER_NOT_FOUND,
      })
    })
  })

  test.describe("When a game starts with an existing team", () => {
    let gameId: string
    let roomSession: APIRequestContext
    let playerSession: APIRequestContext
    let existingTeamId: string

    test.beforeEach(async ({ playwright }) => {
      const fixture = await gameSessionCreate(playwright)
      gameId = fixture.gameId
      roomSession = track(fixture.session)
      existingTeamId = (await teamCreate(roomSession, gameId)).teamId
      const [aliceSession, bobSession] = await createPlayerSessions(
        playwright,
        roomSession,
        2
      )
      playerSession = aliceSession!
      await playerClaim(aliceSession!, gameId, "Alice")
      await playerClaim(bobSession!, gameId, "Bob")
      await aliceSession!.post(teamPlayersPath(gameId, existingTeamId))
      await bobSession!.post(teamPlayersPath(gameId, existingTeamId))
      await aliceSession!.post(readyPath(gameId))
      await bobSession!.post(readyPath(gameId))
      const before = await gameRead(roomSession, gameId)
      const start = await aliceSession!.patch(`/api/v1/games/${gameId}`, {
        data: { level: 1, expectedRevision: before.revision },
      })
      expect(start.status()).toBe(200)
    })

    test("rejects team creation", async () => {
      const response = await playerSession.post(
        `/api/v1/games/${gameId}/teams`,
        {
          data: { name: "Team Three", color: "#654321" },
        }
      )

      expect(response.status()).toBe(409)
      expect(await response.json()).toMatchObject({
        error: ApiErrorCode.GAME_NOT_IN_LOBBY,
      })
    })

    test("rejects team deletion", async () => {
      const response = await roomSession.delete(
        teamPath(gameId, existingTeamId)
      )

      expect(response.status()).toBe(409)
      expect(await response.json()).toMatchObject({
        error: ApiErrorCode.GAME_NOT_IN_LOBBY,
      })
    })
  })

  test.describe("When a game starts with an assigned player", () => {
    let gameId: string
    let roomSession: APIRequestContext
    let playerSession: APIRequestContext
    let playerIds: string[]
    let existingTeamId: string
    let destinationTeamId: string

    test.beforeEach(async ({ playwright }) => {
      const fixture = await gameSessionCreate(
        playwright,
        GAME_WITH_FOUR_PLAYERS
      )
      gameId = fixture.gameId
      roomSession = track(fixture.session)
      playerSession = track(
        await createPlayerApiContext(playwright, roomSession)
      )
      existingTeamId = (await teamCreate(roomSession, gameId)).teamId
      destinationTeamId = (await teamCreate(roomSession, gameId)).teamId
      const [anotherSession, thirdSession, fourthSession] =
        await createPlayerSessions(playwright, roomSession, 3)
      playerIds = (
        await claimPlayers(
          [playerSession, anotherSession!, thirdSession!, fourthSession!],
          gameId,
          ["Alice", "Bob", "Cara", "Dan"]
        )
      ).map(({ playerId }) => playerId)
      await playerSession.post(teamPlayersPath(gameId, existingTeamId))
      await anotherSession!.post(teamPlayersPath(gameId, existingTeamId))
      await thirdSession!.post(teamPlayersPath(gameId, destinationTeamId))
      await fourthSession!.post(teamPlayersPath(gameId, destinationTeamId))
      for (const session of [
        playerSession,
        anotherSession!,
        thirdSession!,
        fourthSession!,
      ]) {
        await session.post(readyPath(gameId))
      }
      const before = await gameRead(roomSession, gameId)
      const start = await playerSession.patch(`/api/v1/games/${gameId}`, {
        data: { level: 1, expectedRevision: before.revision },
      })
      expect(start.status()).toBe(200)
    })

    test("rejects assigning the player to another team", async () => {
      const response = await playerSession.post(
        teamPlayersPath(gameId, destinationTeamId)
      )

      expect(response.status()).toBe(409)
      expect(await response.json()).toMatchObject({
        error: ApiErrorCode.GAME_NOT_IN_LOBBY,
      })
    })

    test("rejects leaving the current team", async () => {
      const response = await playerSession.delete(
        teamPlayersPath(gameId, existingTeamId)
      )

      expect(response.status()).toBe(409)
      expect(await response.json()).toMatchObject({
        error: ApiErrorCode.GAME_NOT_IN_LOBBY,
      })
    })

    test("rejects changing the player's readiness", async () => {
      const response = await playerSession.delete(readyPath(gameId))

      expect(response.status()).toBe(409)
      expect(await response.json()).toMatchObject({
        error: ApiErrorCode.GAME_NOT_IN_LOBBY,
      })
    })

    test("rejects self-removal after the game starts", async () => {
      const stateBeforeRemoval = await gameRead(roomSession, gameId)
      const playerKey = redisKeys.gamePlayer(gameId, playerIds[0]!)
      const redis = createTrackedRedisClient()
      const playerBeforeRemoval = await redis.hgetall(playerKey)
      const subscriber = await createTrackedSubscriber(gameId)

      const response = await playerSession.delete(playerPath(gameId))

      expect(response.status()).toBe(409)
      expect(await response.json()).toMatchObject({
        error: ApiErrorCode.GAME_NOT_IN_LOBBY,
      })
      expect(response.headers()["set-cookie"]).toBeUndefined()
      expect(await gameRead(roomSession, gameId)).toEqual(stateBeforeRemoval)
      expect(await redis.hgetall(playerKey)).toEqual(playerBeforeRemoval)
      expect(
        await redis.sismember(redisKeys.players(gameId), playerIds[0]!)
      ).toBe(1)
      expect(await subscriber.hasMessageAfterPing()).toBe(false)

      const identityRemainsValid = await playerSession.delete(readyPath(gameId))
      expect(identityRemainsValid.status()).toBe(409)
      expect(await identityRemainsValid.json()).toMatchObject({
        error: ApiErrorCode.GAME_NOT_IN_LOBBY,
      })
    })
  })

  test.describe("When a game starts with a pending removal vote", () => {
    let gameId: string
    let roomSession: APIRequestContext
    let callerSession: APIRequestContext
    let targetPlayerId: string

    test.beforeEach(async ({ playwright }) => {
      const fixture = await gameSessionCreate(
        playwright,
        GAME_WITH_FOUR_PLAYERS
      )
      gameId = fixture.gameId
      roomSession = track(fixture.session)
      const [targetSession, caller, thirdSession, fourthSession] =
        await createPlayerSessions(playwright, roomSession, 4)
      callerSession = caller!
      targetPlayerId = (await playerClaim(targetSession!, gameId, "Alice"))
        .playerId
      await playerClaim(callerSession, gameId, "Bob")
      await playerClaim(thirdSession!, gameId, "Cara")
      await playerClaim(fourthSession!, gameId, "Dan")
      const team = await teamCreate(targetSession!, gameId)
      const otherTeam = await teamCreate(thirdSession!, gameId)
      await targetSession!.post(teamPlayersPath(gameId, team.teamId))
      await callerSession.post(teamPlayersPath(gameId, team.teamId))
      await thirdSession!.post(teamPlayersPath(gameId, otherTeam.teamId))
      await fourthSession!.post(teamPlayersPath(gameId, otherTeam.teamId))
      await targetSession!.post(readyPath(gameId))
      await callerSession.post(readyPath(gameId))
      await thirdSession!.post(readyPath(gameId))
      await fourthSession!.post(readyPath(gameId))
      expect(
        (
          await callerSession.post(removeVotePath(gameId, targetPlayerId))
        ).status()
      ).toBe(200)
      const before = await gameRead(roomSession, gameId)
      const start = await callerSession.patch(`/api/v1/games/${gameId}`, {
        data: { level: 1, expectedRevision: before.revision },
      })
      expect(start.status()).toBe(200)
    })

    test("rejects new removal approvals", async () => {
      const response = await callerSession.post(
        removeVotePath(gameId, targetPlayerId)
      )

      expect(response.status()).toBe(409)
      expect(await response.json()).toMatchObject({
        error: ApiErrorCode.GAME_NOT_IN_LOBBY,
      })
    })

    test("rejects removal approval cancellation", async () => {
      const response = await callerSession.delete(
        removeVotePath(gameId, targetPlayerId)
      )

      expect(response.status()).toBe(409)
      expect(await response.json()).toMatchObject({
        error: ApiErrorCode.GAME_NOT_IN_LOBBY,
      })
    })

    test("rejects removal vote status after the game leaves the lobby", async () => {
      const response = await callerSession.get(
        removeVotePath(gameId, targetPlayerId)
      )

      expect(response.status()).toBe(409)
      expect(await response.json()).toMatchObject({
        error: ApiErrorCode.GAME_NOT_IN_LOBBY,
      })
    })

    test("clears pending votes when the game leaves the lobby", async () => {
      const redis = createTrackedRedisClient()
      const voteExists = await redis.exists(
        redisKeys.removePlayerVote(gameId, targetPlayerId)
      )
      const approvalsExist = await redis.exists(
        redisKeys.removePlayerVoteApprovals(gameId, targetPlayerId)
      )
      expect(voteExists).toBe(0)
      expect(approvalsExist).toBe(0)
    })
  })

  test.describe("Idempotent readiness updates", () => {
    let gameId: string
    let session: APIRequestContext
    let eventSubscription:
      Awaited<ReturnType<typeof subscribeToGameStateEvents>> | undefined

    test.beforeEach(async ({ playwright }) => {
      const fixture = await gameSessionCreate(playwright)
      gameId = fixture.gameId
      session = track(fixture.session)
      const teamId = (await teamCreate(session, gameId)).teamId
      await playerClaim(session, gameId)
      expect(
        (await session.post(teamPlayersPath(gameId, teamId))).status()
      ).toBe(200)
    })

    test.afterEach(async () => {
      await eventSubscription?.close()
      eventSubscription = undefined
    })

    test("does not publish a repeated not-ready update", async () => {
      eventSubscription = await subscribeToGameStateEvents(gameId)
      const before = await gameRead(session, gameId)

      const response = await session.delete(readyPath(gameId))

      expect(response.status()).toBe(200)
      expect(await gameRead(session, gameId)).toEqual(before)
      expect(await eventSubscription.hasMessageAfterPing()).toBe(false)
    })

    test("does not publish a repeated ready update", async () => {
      expect((await session.post(readyPath(gameId))).status()).toBe(200)
      const before = await gameRead(session, gameId)
      eventSubscription = await subscribeToGameStateEvents(gameId)

      const response = await session.post(readyPath(gameId))

      expect(response.status()).toBe(200)
      expect(await gameRead(session, gameId)).toEqual(before)
      expect(await eventSubscription.hasMessageAfterPing()).toBe(false)
    })
  })

  test.describe("When a player removes their own claim in the lobby", () => {
    let gameId: string
    let roomSession: APIRequestContext
    let playerSessions: APIRequestContext[]
    let playerIds: Record<string, string>
    let teamId: string
    let redis: ReturnType<typeof createTrackedRedisClient>
    let revisionBeforeRemoval: number

    test.beforeEach(async ({ playwright }) => {
      const fixture = await gameSessionCreate(
        playwright,
        GAME_WITH_THREE_PLAYERS
      )
      gameId = fixture.gameId
      roomSession = track(fixture.session)
      teamId = (await teamCreate(roomSession, gameId)).teamId
      playerSessions = await createPlayerSessions(playwright, roomSession, 3)
      const names = ["Alice", "Bob", "Cara"]
      playerIds = Object.fromEntries(
        await Promise.all(
          playerSessions.map(async (session, index) => {
            const player = await playerClaim(session, gameId, names[index]!)
            return [names[index]!, player.playerId]
          })
        )
      )

      for (const [index, playerName] of ["Alice", "Bob"].entries()) {
        expect(
          (
            await playerSessions[index]!.post(teamPlayersPath(gameId, teamId))
          ).status()
        ).toBe(200)
        expect(
          (await playerSessions[index]!.post(readyPath(gameId))).status()
        ).toBe(200)
        expect(PlayerIdSchema.safeParse(playerIds[playerName]).success).toBe(
          true
        )
      }

      redis = createTrackedRedisClient()
      await redis.hset(
        redisKeys.gamePlayer(gameId, playerIds.Cara!),
        "ready",
        "1"
      )
      revisionBeforeRemoval = (await gameRead(roomSession, gameId)).revision
    })

    test("resets readiness of remaining team members and unassigned players", async () => {
      const subscriber = await createTrackedSubscriber(gameId)
      const alicePlayerId = playerIds.Alice!
      const normalizedName = await redis.hget(
        redisKeys.gamePlayer(gameId, alicePlayerId),
        "normalized_name"
      )

      const response = await playerSessions[0]!.delete(playerPath(gameId))

      expect(response.status()).toBe(200)
      expect(response.headers()["set-cookie"]).toContain("Max-Age=0")
      const state = await gameRead(roomSession, gameId)
      expect(state.revision).toBe(revisionBeforeRemoval + 1)
      expect(state.teams).toMatchObject([
        {
          teamId,
          players: [{ playerId: playerIds.Bob, ready: false }],
        },
      ])
      expect(state.unassignedPlayers).toEqual([
        { playerId: playerIds.Cara, name: "Cara", ready: false },
      ])
      expect(
        await redis.hgetall(redisKeys.gamePlayer(gameId, alicePlayerId))
      ).toEqual({})
      expect(
        await redis.sismember(redisKeys.players(gameId), alicePlayerId)
      ).toBe(0)
      expect(
        await redis.sismember(redisKeys.playerNames(gameId), normalizedName!)
      ).toBe(0)
      expect(
        await redis.hget(redisKeys.gamePlayer(gameId, playerIds.Bob!), "ready")
      ).toBe("0")
      expect(
        await redis.hget(redisKeys.gamePlayer(gameId, playerIds.Cara!), "ready")
      ).toBe("0")
      expect(await subscriber.nextMessage()).toEqual({
        type: GameEventType.STATE_CHANGED,
        data: state,
      })
      expect(await subscriber.hasMessageAfterPing()).toBe(false)
    })

    test("resets readiness after self-removal cascades a pending vote", async () => {
      const bobPlayerId = playerIds.Bob!
      const pendingVote = await playerSessions[2]!.post(
        removeVotePath(gameId, bobPlayerId)
      )
      expect(pendingVote.status()).toBe(200)
      expect(await pendingVote.json()).toMatchObject({
        approvals: 1,
        requiredApprovals: 2,
        pending: true,
        removed: false,
      })
      const revisionBeforeSelfRemoval = (await gameRead(roomSession, gameId))
        .revision
      const subscriber = await createTrackedSubscriber(gameId)

      const response = await playerSessions[0]!.delete(playerPath(gameId))

      expect(response.status()).toBe(200)
      const state = await gameRead(roomSession, gameId)
      expect(state.revision).toBe(revisionBeforeSelfRemoval + 1)
      expect(state.teams).toMatchObject([{ teamId, players: [] }])
      expect(state.unassignedPlayers).toEqual([
        { playerId: playerIds.Cara, name: "Cara", ready: false },
      ])
      for (const removedPlayerId of [playerIds.Alice!, bobPlayerId]) {
        expect(
          await redis.hgetall(redisKeys.gamePlayer(gameId, removedPlayerId))
        ).toEqual({})
        expect(
          await redis.sismember(redisKeys.players(gameId), removedPlayerId)
        ).toBe(0)
      }
      expect(
        await redis.hget(redisKeys.gamePlayer(gameId, playerIds.Cara!), "ready")
      ).toBe("0")
      expect(await subscriber.nextMessage()).toEqual({
        type: GameEventType.STATE_CHANGED,
        data: state,
      })
      expect(await subscriber.hasMessageAfterPing()).toBe(false)
    })

    test("does not partially remove a player when a remaining readiness value is invalid", async () => {
      const invalidPlayerId = playerIds.Cara!
      const invalidPlayerKey = redisKeys.gamePlayer(gameId, invalidPlayerId)
      await redis.hset(invalidPlayerKey, "ready", "invalid")
      const invalidPlayerBefore = await redis.hgetall(invalidPlayerKey)
      const alicePlayerId = playerIds.Alice!
      const alicePlayerBefore = await redis.hgetall(
        redisKeys.gamePlayer(gameId, alicePlayerId)
      )
      const revisionBefore = await redis.hget(
        redisKeys.game(gameId),
        "revision"
      )
      const subscriber = await createTrackedSubscriber(gameId)

      const response = await playerSessions[0]!.delete(playerPath(gameId))

      expect(response.status()).toBe(500)
      expect(await response.json()).toMatchObject({
        error: ApiErrorCode.INTERNAL_SERVER_ERROR,
      })
      expect(await redis.hgetall(invalidPlayerKey)).toEqual(invalidPlayerBefore)
      expect(
        await redis.hgetall(redisKeys.gamePlayer(gameId, alicePlayerId))
      ).toEqual(alicePlayerBefore)
      expect(
        await redis.sismember(redisKeys.players(gameId), alicePlayerId)
      ).toBe(1)
      expect(
        await redis.smembers(redisKeys.teamPlayers(gameId, teamId))
      ).toEqual(expect.arrayContaining([alicePlayerId, playerIds.Bob!]))
      expect(await redis.hget(redisKeys.game(gameId), "revision")).toBe(
        revisionBefore
      )
      expect(await subscriber.hasMessageAfterPing()).toBe(false)
    })
  })

  test.describe("Self-removing from a team", () => {
    let gameId: string
    let session: APIRequestContext
    let teamId: string
    let playerId: string
    let revisionBeforeRemoval: number

    test.beforeEach(async ({ playwright }) => {
      const fixture = await gameSessionCreate(playwright)
      gameId = fixture.gameId
      session = track(fixture.session)
      teamId = (await teamCreate(session, gameId)).teamId
      playerId = (await playerClaim(session, gameId)).playerId
      expect(
        (await session.post(teamPlayersPath(gameId, teamId))).status()
      ).toBe(200)
      revisionBeforeRemoval = (await gameRead(session, gameId)).revision
    })

    test("removes the player and invalidates their identity", async () => {
      const response = await session.delete(playerPath(gameId))

      expect(response.status()).toBe(200)
      expect(response.headers()["set-cookie"]).toContain("Max-Age=0")
      const state = await gameRead(session, gameId)
      expect(state.revision).toBe(revisionBeforeRemoval + 1)
      expect(state.teams).toMatchObject([{ teamId, players: [] }])
      expect(state.unassignedPlayers).toEqual([])

      const staleIdentityRequest = await session.post(readyPath(gameId))
      expect(staleIdentityRequest.status()).toBe(401)

      const replacement = await session.post(playerPath(gameId), {
        data: { name: TEST_FIXTURES.player.name },
      })
      expect(replacement.status()).toBe(201)
      expect((await replacement.json()).playerId).not.toBe(playerId)
    })
  })
})
