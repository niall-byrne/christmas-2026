import { expect, test } from "@/e2e/resources/test"
import { type APIRequestContext } from "@playwright/test"
import { GameEventType } from "@/contracts/game/api/data"
import { gameSessionCreate, gameRead } from "@/e2e/resources/games"
import { playerClaim } from "@/e2e/resources/players"
import { TEST_FIXTURES } from "@/e2e/resources/fixtures"
import { teamCreate } from "@/e2e/resources/teams"
import { gameApiPaths } from "@/e2e/resources/gameApiPaths"
import { createLobbyTestHelpers } from "@/e2e/resources/lobbyTestHelpers"

test.describe("Lobby message integration", () => {
  const lobby = createLobbyTestHelpers()

  test.afterEach(async () => lobby.dispose())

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
      roomSession = lobby.track(fixture.session)
      const [createdPlayerSession] = await lobby.createPlayerSessions(
        playwright,
        roomSession,
        1
      )
      playerSession = createdPlayerSession!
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
        revisionBefore = (await gameRead(roomSession, gameId)).game.revision
        const subscriber = await lobby.createTrackedSubscriber(gameId)
        const response = await playerSession!.post(
          gameApiPaths.message(gameId),
          {
            data: { text: MESSAGE_FIXTURES.unassigned },
          }
        )
        responseStatus = response.status()
        event = await subscriber.nextMessage()
        revisionAfter = (await gameRead(roomSession, gameId)).game.revision
      })

      test("publishes the lobby message without changing game revision", () => {
        expect(responseStatus).toBe(202)
        expect(revisionAfter).toBe(revisionBefore)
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
          (
            await playerSession!.post(gameApiPaths.teamPlayers(gameId, teamId))
          ).status()
        ).toBe(200)
        revisionBefore = (await gameRead(roomSession, gameId)).game.revision
        const subscriber = await lobby.createTrackedSubscriber(gameId)
        const response = await playerSession!.post(
          gameApiPaths.message(gameId),
          {
            data: { text: MESSAGE_FIXTURES.assigned },
          }
        )
        responseStatus = response.status()
        event = await subscriber.nextMessage()
        revisionAfter = (await gameRead(roomSession, gameId)).game.revision
      })

      test("publishes the lobby message with team context without changing revision", () => {
        expect(responseStatus).toBe(202)
        expect(revisionAfter).toBe(revisionBefore)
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
    })
  })
})
