import { expect, test } from "@/e2e/resources/test"
import { type APIRequestContext } from "@playwright/test"
import { type GameReadResponse } from "@/contracts/game/api/data"
import { ApiErrorCode, GameEventType } from "@/contracts/game/api/data"
import { createPlayerApiContext } from "@/e2e/resources/api"
import { gameSessionCreate, gameRead } from "@/e2e/resources/games"
import { teamCreate } from "@/e2e/resources/teams"
import { PlayerIdSchema } from "@/schemas/game/api"
import { gameApiPaths } from "@/e2e/resources/gameApiPaths"
import {
  createLobbyTestHelpers,
  LOBBY_TEST_GAMES,
} from "@/e2e/resources/lobbyTestHelpers"

test.describe("Lobby self-removal", () => {
  const lobby = createLobbyTestHelpers()
  type StateInspector = ReturnType<typeof lobby.createStateInspector>
  type PlayerPersistenceState = Awaited<ReturnType<StateInspector["player"]>>

  test.afterEach(async () => lobby.dispose())

  test.describe("When a player removes their own claim in the lobby", () => {
    let gameId: string
    let roomSession: APIRequestContext
    let playerSessions: APIRequestContext[]
    let playerIds: Record<string, string>
    let teamId: string
    let persistence: StateInspector
    let revisionBeforeRemoval: number

    test.beforeEach(async ({ playwright }) => {
      const fixture = await gameSessionCreate(
        playwright,
        LOBBY_TEST_GAMES.threePlayers
      )
      gameId = fixture.gameId
      roomSession = lobby.track(fixture.session)
      teamId = (await teamCreate(roomSession, gameId)).teamId
      playerSessions = await lobby.createPlayerSessions(
        playwright,
        roomSession,
        3
      )
      const names = ["Alice", "Bob", "Cara"]
      playerIds = await lobby.claimNamedPlayers(playerSessions, gameId, names)

      for (const [index, playerName] of ["Alice", "Bob"].entries()) {
        expect(
          (
            await playerSessions[index]!.post(
              gameApiPaths.teamPlayers(gameId, teamId)
            )
          ).status()
        ).toBe(200)
        expect(
          (
            await playerSessions[index]!.post(gameApiPaths.ready(gameId))
          ).status()
        ).toBe(200)
        expect(PlayerIdSchema.safeParse(playerIds[playerName]).success).toBe(
          true
        )
      }

      persistence = lobby.createStateInspector()
      await persistence.setPlayerReadiness(gameId, playerIds.Cara!, "ready")
      revisionBeforeRemoval = (await gameRead(roomSession, gameId)).game
        .revision
    })

    test.describe("when an assigned player self-removes", () => {
      let responseStatus: number
      let responseHeaders: Record<string, string>
      let state: GameReadResponse
      let subscriber: Awaited<ReturnType<typeof lobby.createTrackedSubscriber>>

      test.beforeEach(async () => {
        subscriber = await lobby.createTrackedSubscriber(gameId)

        const response = await playerSessions[0]!.delete(
          gameApiPaths.player(gameId)
        )
        responseStatus = response.status()
        responseHeaders = response.headers()
        state = (await gameRead(roomSession, gameId)) as GameReadResponse
      })

      test("removes the player and invalidates their identity", async () => {
        const alicePlayerId = playerIds.Alice!
        expect(responseStatus).toBe(200)
        expect(responseHeaders["set-cookie"]).toContain("Max-Age=0")
        expect(await persistence.player(gameId, alicePlayerId)).toEqual({
          exists: false,
          registered: false,
          readiness: "missing",
        })
      })

      test("releases the player's name for a new claim", async ({
        playwright,
      }) => {
        const retrySession = lobby.track(
          await createPlayerApiContext(playwright, roomSession)
        )
        const nameReclaim = await retrySession.post(
          gameApiPaths.player(gameId),
          { data: { name: "Alice" } }
        )

        expect(nameReclaim.status()).toBe(201)
      })

      test("resets readiness for players who remain in the lobby", async () => {
        expect(state.game.revision).toBe(revisionBeforeRemoval + 1)
        expect(state.teams).toMatchObject([{ teamId }])
        expect(state.players).toEqual(
          expect.arrayContaining([
            {
              playerId: playerIds.Bob,
              name: "Bob",
              teamId,
            },
            {
              playerId: playerIds.Cara,
              name: "Cara",
              teamId: null,
            },
          ])
        )
        expect(state.lobby.readinessByPlayerId[playerIds.Bob!]).toBe(false)
        expect(state.lobby.readinessByPlayerId[playerIds.Cara!]).toBe(false)
        expect(
          (await persistence.player(gameId, playerIds.Bob!)).readiness
        ).toBe("not-ready")
        expect(
          (await persistence.player(gameId, playerIds.Cara!)).readiness
        ).toBe("not-ready")
      })

      test("publishes one game state change", async () => {
        expect(await subscriber.nextMessage()).toEqual({
          type: GameEventType.STATE_CHANGED,
          data: state,
        })
        expect(await subscriber.hasMessageAfterPing()).toBe(false)
      })
    })

    test.describe("when self-removal cancels a pending vote", () => {
      let revisionBeforeSelfRemoval: number
      let state: GameReadResponse
      let subscriber: Awaited<ReturnType<typeof lobby.createTrackedSubscriber>>

      test.beforeEach(async () => {
        const pendingVote = await playerSessions[2]!.post(
          gameApiPaths.removeVote(gameId, playerIds.Bob!)
        )
        expect(pendingVote.status()).toBe(200)
        expect(await pendingVote.json()).toMatchObject({
          approvals: 1,
          requiredApprovals: 2,
          pending: true,
          removed: false,
        })
        revisionBeforeSelfRemoval = (
          (await gameRead(roomSession, gameId)) as GameReadResponse
        ).game.revision
        subscriber = await lobby.createTrackedSubscriber(gameId)

        await playerSessions[0]!.delete(gameApiPaths.player(gameId))
        state = (await gameRead(roomSession, gameId)) as GameReadResponse
      })

      test("removes the departing player and the vote target", async () => {
        expect(state.game.revision).toBe(revisionBeforeSelfRemoval + 1)
        expect(state.teams).toMatchObject([{ teamId }])
        expect(state.players).toEqual([
          {
            playerId: playerIds.Cara,
            name: "Cara",
            teamId: null,
          },
        ])
        for (const removedPlayerId of [playerIds.Alice!, playerIds.Bob!]) {
          expect(
            await persistence.player(gameId, removedPlayerId)
          ).toMatchObject({
            exists: false,
            registered: false,
          })
        }
      })

      test("resets readiness and publishes the updated game state", async () => {
        expect(
          (await persistence.player(gameId, playerIds.Cara!)).readiness
        ).toBe("not-ready")
        expect(await subscriber.nextMessage()).toEqual({
          type: GameEventType.STATE_CHANGED,
          data: state,
        })
        expect(await subscriber.hasMessageAfterPing()).toBe(false)
      })
    })

    test.describe("when a remaining player's readiness is invalid", () => {
      let invalidPlayerBefore: PlayerPersistenceState
      let alicePlayerBefore: PlayerPersistenceState
      let revisionBefore: number
      let responseStatus: number
      let responseBody: unknown
      let subscriber: Awaited<ReturnType<typeof lobby.createTrackedSubscriber>>

      test.beforeEach(async () => {
        const invalidPlayerId = playerIds.Cara!
        await persistence.setPlayerReadiness(gameId, invalidPlayerId, "invalid")
        invalidPlayerBefore = await persistence.player(gameId, invalidPlayerId)
        alicePlayerBefore = await persistence.player(gameId, playerIds.Alice!)
        revisionBefore = (await gameRead(roomSession, gameId)).game.revision
        subscriber = await lobby.createTrackedSubscriber(gameId)

        const response = await playerSessions[0]!.delete(
          gameApiPaths.player(gameId)
        )
        responseStatus = response.status()
        responseBody = await response.json()
      })

      test("rejects the request without changing player records", async () => {
        expect(responseStatus).toBe(500)
        expect(responseBody).toMatchObject({
          error: ApiErrorCode.INTERNAL_SERVER_ERROR,
        })
        expect(await persistence.player(gameId, playerIds.Cara!)).toEqual(
          invalidPlayerBefore
        )
        expect(await persistence.player(gameId, playerIds.Alice!)).toEqual(
          alicePlayerBefore
        )
        expect((await persistence.team(gameId, teamId)).members).toEqual(
          expect.arrayContaining([playerIds.Alice!, playerIds.Bob!])
        )
      })

      test("preserves the game revision and publishes no event", async () => {
        expect((await gameRead(roomSession, gameId)).game.revision).toBe(
          revisionBefore
        )
        expect(await subscriber.hasMessageAfterPing()).toBe(false)
      })
    })
  })
})
