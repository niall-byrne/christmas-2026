import { expect, test } from "@/e2e/resources/test"
import { type APIRequestContext } from "@playwright/test"
import { ApiErrorCode } from "@/contracts/game/api/data"
import { createPlayerApiContext } from "@/e2e/resources/api"
import { gameSessionCreate, gameRead } from "@/e2e/resources/games"
import { playerClaim } from "@/e2e/resources/players"
import { teamCreate } from "@/e2e/resources/teams"
import { gameApiPaths } from "@/e2e/resources/gameApiPaths"
import {
  createLobbyTestHelpers,
  LOBBY_TEST_GAMES,
} from "@/e2e/resources/lobbyTestHelpers"

test.describe("Lobby game start restrictions", () => {
  const lobby = createLobbyTestHelpers()

  test.afterEach(async () => lobby.dispose())

  test.describe("When a game starts with an existing team", () => {
    let gameId: string
    let roomSession: APIRequestContext
    let playerSession: APIRequestContext
    let existingTeamId: string

    test.beforeEach(async ({ playwright }) => {
      const fixture = await gameSessionCreate(playwright)
      gameId = fixture.gameId
      roomSession = lobby.track(fixture.session)
      existingTeamId = (await teamCreate(roomSession, gameId)).teamId
      const [aliceSession, bobSession] = await lobby.createPlayerSessions(
        playwright,
        roomSession,
        2
      )
      playerSession = aliceSession!
      await playerClaim(aliceSession!, gameId, "Alice")
      await playerClaim(bobSession!, gameId, "Bob")
      await aliceSession!.post(gameApiPaths.teamPlayers(gameId, existingTeamId))
      await bobSession!.post(gameApiPaths.teamPlayers(gameId, existingTeamId))
      await aliceSession!.post(gameApiPaths.ready(gameId))
      await bobSession!.post(gameApiPaths.ready(gameId))

      const before = await gameRead(roomSession, gameId)
      const start = await aliceSession!.patch(`/api/v1/games/${gameId}`, {
        data: { level: 1, expectedRevision: before.game.revision },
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
        gameApiPaths.team(gameId, existingTeamId)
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
        LOBBY_TEST_GAMES.fourPlayers
      )
      gameId = fixture.gameId
      roomSession = lobby.track(fixture.session)
      playerSession = lobby.track(
        await createPlayerApiContext(playwright, roomSession)
      )
      existingTeamId = (await teamCreate(roomSession, gameId)).teamId
      destinationTeamId = (await teamCreate(roomSession, gameId)).teamId
      const [anotherSession, thirdSession, fourthSession] =
        await lobby.createPlayerSessions(playwright, roomSession, 3)
      playerIds = (
        await lobby.claimPlayers(
          [playerSession, anotherSession!, thirdSession!, fourthSession!],
          gameId,
          ["Alice", "Bob", "Cara", "Dan"]
        )
      ).map(({ playerId }) => playerId)
      await playerSession.post(gameApiPaths.teamPlayers(gameId, existingTeamId))
      await anotherSession!.post(
        gameApiPaths.teamPlayers(gameId, existingTeamId)
      )
      await thirdSession!.post(
        gameApiPaths.teamPlayers(gameId, destinationTeamId)
      )
      await fourthSession!.post(
        gameApiPaths.teamPlayers(gameId, destinationTeamId)
      )
      for (const session of [
        playerSession,
        anotherSession!,
        thirdSession!,
        fourthSession!,
      ]) {
        await session.post(gameApiPaths.ready(gameId))
      }

      const before = await gameRead(roomSession, gameId)
      const start = await playerSession.patch(`/api/v1/games/${gameId}`, {
        data: { level: 1, expectedRevision: before.game.revision },
      })
      expect(start.status()).toBe(200)
    })

    test("rejects assigning the player to another team", async () => {
      const response = await playerSession.post(
        gameApiPaths.teamPlayers(gameId, destinationTeamId)
      )

      expect(response.status()).toBe(409)
      expect(await response.json()).toMatchObject({
        error: ApiErrorCode.GAME_NOT_IN_LOBBY,
      })
    })

    test("rejects leaving the current team", async () => {
      const response = await playerSession.delete(
        gameApiPaths.teamPlayers(gameId, existingTeamId)
      )

      expect(response.status()).toBe(409)
      expect(await response.json()).toMatchObject({
        error: ApiErrorCode.GAME_NOT_IN_LOBBY,
      })
    })

    test("rejects changing the player's readiness", async () => {
      const response = await playerSession.delete(gameApiPaths.ready(gameId))

      expect(response.status()).toBe(409)
      expect(await response.json()).toMatchObject({
        error: ApiErrorCode.GAME_NOT_IN_LOBBY,
      })
    })

    test.describe("when a player attempts self-removal after the game starts", () => {
      let removalStatus: number
      let removalBody: unknown
      let removalHeaders: Record<string, string>
      let identityStatus: number
      let identityBody: unknown
      let stateBeforeRemoval: Awaited<ReturnType<typeof gameRead>>
      let stateAfterRemoval: Awaited<ReturnType<typeof gameRead>>
      let playerBeforeRemoval: Awaited<
        ReturnType<ReturnType<typeof lobby.createStateInspector>["player"]>
      >
      let playerAfterRemoval: Awaited<
        ReturnType<ReturnType<typeof lobby.createStateInspector>["player"]>
      >
      let state: ReturnType<typeof lobby.createStateInspector>
      let subscriber: Awaited<ReturnType<typeof lobby.createTrackedSubscriber>>

      test.beforeEach(async () => {
        stateBeforeRemoval = await gameRead(roomSession, gameId)
        state = lobby.createStateInspector()
        playerBeforeRemoval = await state.player(gameId, playerIds[0]!)
        subscriber = await lobby.createTrackedSubscriber(gameId)

        const response = await playerSession.delete(gameApiPaths.player(gameId))
        removalStatus = response.status()
        removalBody = await response.json()
        removalHeaders = response.headers()
        stateAfterRemoval = await gameRead(roomSession, gameId)
        playerAfterRemoval = await state.player(gameId, playerIds[0]!)

        const identityRemainsValid = await playerSession.delete(
          gameApiPaths.ready(gameId)
        )
        identityStatus = identityRemainsValid.status()
        identityBody = await identityRemainsValid.json()
      })

      test("rejects self-removal outside the lobby", () => {
        expect(removalStatus).toBe(409)
        expect(removalBody).toMatchObject({
          error: ApiErrorCode.GAME_NOT_IN_LOBBY,
        })
        expect(removalHeaders["set-cookie"]).toBeUndefined()
      })

      test("preserves the game and player records", async () => {
        expect(stateAfterRemoval).toEqual(stateBeforeRemoval)
        expect(playerAfterRemoval).toEqual(playerBeforeRemoval)
        expect(playerAfterRemoval).toMatchObject({
          exists: true,
          registered: true,
        })
      })

      test("keeps the player identity valid and publishes no change", async () => {
        expect(identityStatus).toBe(409)
        expect(identityBody).toMatchObject({
          error: ApiErrorCode.GAME_NOT_IN_LOBBY,
        })
        expect(await subscriber.hasMessageAfterPing()).toBe(false)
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
        LOBBY_TEST_GAMES.fourPlayers
      )
      gameId = fixture.gameId
      roomSession = lobby.track(fixture.session)
      const [targetSession, caller, thirdSession, fourthSession] =
        await lobby.createPlayerSessions(playwright, roomSession, 4)
      callerSession = caller!
      targetPlayerId = (await playerClaim(targetSession!, gameId, "Alice"))
        .playerId
      await playerClaim(callerSession, gameId, "Bob")
      await playerClaim(thirdSession!, gameId, "Cara")
      await playerClaim(fourthSession!, gameId, "Dan")
      const team = await teamCreate(targetSession!, gameId)
      const otherTeam = await teamCreate(thirdSession!, gameId)
      await targetSession!.post(gameApiPaths.teamPlayers(gameId, team.teamId))
      await callerSession.post(gameApiPaths.teamPlayers(gameId, team.teamId))
      await thirdSession!.post(
        gameApiPaths.teamPlayers(gameId, otherTeam.teamId)
      )
      await fourthSession!.post(
        gameApiPaths.teamPlayers(gameId, otherTeam.teamId)
      )
      await targetSession!.post(gameApiPaths.ready(gameId))
      await callerSession.post(gameApiPaths.ready(gameId))
      await thirdSession!.post(gameApiPaths.ready(gameId))
      await fourthSession!.post(gameApiPaths.ready(gameId))
      expect(
        (
          await callerSession.post(
            gameApiPaths.removeVote(gameId, targetPlayerId)
          )
        ).status()
      ).toBe(200)

      const before = await gameRead(roomSession, gameId)
      const start = await callerSession.patch(`/api/v1/games/${gameId}`, {
        data: { level: 1, expectedRevision: before.game.revision },
      })
      expect(start.status()).toBe(200)
    })

    test("rejects new removal approvals", async () => {
      const response = await callerSession.post(
        gameApiPaths.removeVote(gameId, targetPlayerId)
      )

      expect(response.status()).toBe(409)
      expect(await response.json()).toMatchObject({
        error: ApiErrorCode.GAME_NOT_IN_LOBBY,
      })
    })

    test("rejects removal approval cancellation", async () => {
      const response = await callerSession.delete(
        gameApiPaths.removeVote(gameId, targetPlayerId)
      )

      expect(response.status()).toBe(409)
      expect(await response.json()).toMatchObject({
        error: ApiErrorCode.GAME_NOT_IN_LOBBY,
      })
    })

    test("rejects removal vote status after the game leaves the lobby", async () => {
      const response = await callerSession.get(
        gameApiPaths.removeVote(gameId, targetPlayerId)
      )

      expect(response.status()).toBe(409)
      expect(await response.json()).toMatchObject({
        error: ApiErrorCode.GAME_NOT_IN_LOBBY,
      })
    })

    test("clears pending votes when the game leaves the lobby", async () => {
      const voteState = await lobby
        .createStateInspector()
        .removalVote(gameId, targetPlayerId)
      expect(voteState).toMatchObject({
        exists: false,
        approvalsExist: false,
      })
    })
  })

  test.describe("Idempotent readiness updates", () => {
    let gameId: string
    let session: APIRequestContext
    let eventSubscription:
      Awaited<ReturnType<typeof lobby.createTrackedSubscriber>> | undefined

    test.beforeEach(async ({ playwright }) => {
      const fixture = await gameSessionCreate(playwright)
      gameId = fixture.gameId
      session = lobby.track(fixture.session)
      const teamId = (await teamCreate(session, gameId)).teamId
      await playerClaim(session, gameId)
      expect(
        (await session.post(gameApiPaths.teamPlayers(gameId, teamId))).status()
      ).toBe(200)
    })

    test.afterEach(async () => {
      await eventSubscription?.close()
      eventSubscription = undefined
    })

    test("does not publish a repeated not-ready update", async () => {
      eventSubscription = await lobby.createTrackedSubscriber(gameId)
      const before = await gameRead(session, gameId)

      const response = await session.delete(gameApiPaths.ready(gameId))

      expect(response.status()).toBe(200)
      expect(await gameRead(session, gameId)).toEqual(before)
      expect(await eventSubscription.hasMessageAfterPing()).toBe(false)
    })

    test("does not publish a repeated ready update", async () => {
      expect((await session.post(gameApiPaths.ready(gameId))).status()).toBe(
        200
      )
      const before = await gameRead(session, gameId)
      eventSubscription = await lobby.createTrackedSubscriber(gameId)

      const response = await session.post(gameApiPaths.ready(gameId))

      expect(response.status()).toBe(200)
      expect(await gameRead(session, gameId)).toEqual(before)
      expect(await eventSubscription.hasMessageAfterPing()).toBe(false)
    })
  })
})
