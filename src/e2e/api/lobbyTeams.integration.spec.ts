import { expect, test } from "@/e2e/resources/test"
import { type APIRequestContext } from "@playwright/test"
import { ApiErrorCode } from "@/contracts/game/api/data"
import { createPlayerApiContext } from "@/e2e/resources/api"
import { gameSessionCreate, gameRead } from "@/e2e/resources/games"
import { playerClaim } from "@/e2e/resources/players"
import { TEST_FIXTURES } from "@/e2e/resources/fixtures"
import { teamCreate } from "@/e2e/resources/teams"
import { gameApiPaths } from "@/e2e/resources/gameApiPaths"
import { createLobbyTestHelpers } from "@/e2e/resources/lobbyTestHelpers"

test.describe("Lobby team membership", () => {
  const lobby = createLobbyTestHelpers()

  test.afterEach(async () => lobby.dispose())

  test.describe("When an unassigned player uses team-only operations", () => {
    let gameId: string
    let session: APIRequestContext
    let state: ReturnType<typeof lobby.createStateInspector>
    let otherTeamId: string
    let revisionBeforeOperations: number

    test.beforeEach(async ({ playwright }) => {
      const fixture = await gameSessionCreate(playwright)
      gameId = fixture.gameId
      session = lobby.track(fixture.session)
      otherTeamId = (await teamCreate(session, gameId)).teamId
      state = lobby.createStateInspector()
      const claim = await session.post(gameApiPaths.player(gameId), {
        data: TEST_FIXTURES.player,
      })
      expect(claim.status()).toBe(201)
      revisionBeforeOperations = (await gameRead(session, gameId)).game.revision
    })

    test("cannot mark themselves ready", async () => {
      const response = await session.post(gameApiPaths.ready(gameId))

      expect(response.status()).toBe(409)
      expect(await response.json()).toMatchObject({
        error: ApiErrorCode.PLAYER_NOT_ASSIGNED,
      })
      expect((await gameRead(session, gameId)).game.revision).toBe(
        revisionBeforeOperations
      )
    })

    test("does not delete another team's empty team on a no-op leave", async () => {
      const response = await session.delete(
        gameApiPaths.teamPlayers(gameId, otherTeamId)
      )

      expect(response.status()).toBe(200)
      expect(await response.json()).toMatchObject({ teamId: null })
      expect(await gameRead(session, gameId)).toMatchObject({
        game: { revision: revisionBeforeOperations },
        players: [
          expect.objectContaining({
            name: TEST_FIXTURES.player.name,
            teamId: null,
          }),
        ],
        teams: [{ teamId: otherTeamId }],
      })
      const teamState = await state.team(gameId, otherTeamId)
      expect(teamState).toMatchObject({
        exists: true,
        registered: true,
        nameReserved: true,
        colorReserved: true,
      })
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
      session = lobby.track(fixture.session)
      teamId = (await teamCreate(session, gameId)).teamId
      playerId = (await playerClaim(session, gameId)).playerId
      expect(
        (await session.post(gameApiPaths.teamPlayers(gameId, teamId))).status()
      ).toBe(200)
      expect((await session.post(gameApiPaths.ready(gameId))).status()).toBe(
        200
      )
    })

    test("unassigns the player and preserves the name claim", async () => {
      const revisionBeforeLeave = (await gameRead(session, gameId)).game
        .revision

      const response = await session.delete(
        gameApiPaths.teamPlayers(gameId, teamId)
      )

      expect(response.status()).toBe(200)
      expect(await response.json()).toMatchObject({
        playerId,
        teamId: null,
        ready: false,
      })
      const state = await gameRead(session, gameId)
      expect(state.game.revision).toBe(revisionBeforeLeave + 1)
      expect(state.teams).toEqual([])
      expect(state.players).toEqual([
        {
          playerId,
          name: TEST_FIXTURES.player.name,
          teamId: null,
        },
      ])
      expect(state.lobby.readinessByPlayerId[playerId]).toBe(false)
    })
  })

  test.describe("When a team with ready players is deleted", () => {
    let gameId: string
    let session: APIRequestContext
    let teamId: string

    test.beforeEach(async ({ playwright }) => {
      const fixture = await gameSessionCreate(playwright)
      gameId = fixture.gameId
      session = lobby.track(fixture.session)
      const [firstPlayerSession, secondPlayerSession] =
        await lobby.createPlayerSessions(playwright, session, 2)
      teamId = (await teamCreate(session, gameId)).teamId

      await lobby.claimPlayers(
        [firstPlayerSession!, secondPlayerSession!],
        gameId,
        ["Alice", "Bob"]
      )
      for (const playerSession of [firstPlayerSession!, secondPlayerSession!]) {
        expect(
          (
            await playerSession.post(gameApiPaths.teamPlayers(gameId, teamId))
          ).status()
        ).toBe(200)
        expect(
          (await playerSession.post(gameApiPaths.ready(gameId))).status()
        ).toBe(200)
      }
    })

    test("returns players to the lobby while preserving their name claims", async ({
      playwright,
    }) => {
      const revisionBeforeDelete = (await gameRead(session, gameId)).game
        .revision
      const response = await session.delete(gameApiPaths.team(gameId, teamId))

      expect(response.status()).toBe(200)
      const game = await gameRead(session, gameId)
      expect(game.game.revision).toBe(revisionBeforeDelete + 1)
      expect(game.teams).toEqual([])
      expect(game.players.filter((player) => player.teamId === null)).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ name: "Alice", teamId: null }),
          expect.objectContaining({ name: "Bob", teamId: null }),
        ])
      )

      const retrySession = lobby.track(
        await createPlayerApiContext(playwright, session)
      )
      for (const name of [TEST_FIXTURES.player.name, "Bob"]) {
        const duplicateClaim = await retrySession.post(
          gameApiPaths.player(gameId),
          {
            data: { name },
          }
        )
        expect(duplicateClaim.status()).toBe(409)
        expect(await duplicateClaim.json()).toMatchObject({
          error: ApiErrorCode.NAME_NOT_AVAILABLE,
        })
      }
    })
  })
})
