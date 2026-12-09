import { expect, test } from "@/e2e/resources/test"
import { type APIRequestContext } from "@playwright/test"
import { createPlayerApiContext } from "@/e2e/resources/api"
import { gameSessionCreate } from "@/e2e/resources/games"
import { playerClaim } from "@/e2e/resources/players"
import { gameApiPaths } from "@/e2e/resources/gameApiPaths"
import {
  createLobbyTestHelpers,
  LOBBY_TEST_GAMES,
} from "@/e2e/resources/lobbyTestHelpers"

test.describe("Lobby removal vote participation", () => {
  const lobby = createLobbyTestHelpers()

  test.afterEach(async () => lobby.dispose())

  test.describe("When a voter leaves during another player's removal vote", () => {
    let scenario: Awaited<ReturnType<typeof lobby.createFourPlayerVoteScenario>>

    test.beforeEach(async ({ playwright }) => {
      scenario = await lobby.createFourPlayerVoteScenario(playwright)
      const { callerSession, anotherSession, gameId, targetPlayerId } = scenario
      const path = gameApiPaths.removeVote(gameId, targetPlayerId)

      expect((await callerSession.post(path)).status()).toBe(200)
      expect((await anotherSession.post(path)).status()).toBe(200)
    })

    test.describe("after an approving voter leaves the game", () => {
      let approvalsAfterDeparture: string[]
      let updatedApprovalBody: unknown
      let finalApprovalBody: unknown

      test.beforeEach(async () => {
        const {
          callerSession,
          anotherSession,
          fourthSession,
          gameId,
          targetPlayerId,
        } = scenario
        const state = lobby.createStateInspector()
        const path = gameApiPaths.removeVote(gameId, targetPlayerId)

        const departure = await callerSession.delete(
          gameApiPaths.player(gameId)
        )
        expect(departure.status()).toBe(200)
        approvalsAfterDeparture = (
          await state.removalVote(gameId, targetPlayerId)
        ).approvalIds

        const updatedApproval = await anotherSession.post(path)
        expect(updatedApproval.status()).toBe(200)
        updatedApprovalBody = await updatedApproval.json()

        const finalApproval = await fourthSession.post(path)
        expect(finalApproval.status()).toBe(200)
        finalApprovalBody = await finalApproval.json()
      })

      test("removes the departed voter's approval", () => {
        expect(approvalsAfterDeparture).toEqual([scenario.anotherPlayerId])
      })

      test("reevaluates the required approvals and completes the removal", () => {
        expect(updatedApprovalBody).toMatchObject({
          approvals: 1,
          requiredApprovals: 2,
          pending: true,
        })
        expect(finalApprovalBody).toMatchObject({
          targetPlayerId: scenario.targetPlayerId,
          approvals: 0,
          requiredApprovals: 0,
          pending: false,
          removed: true,
        })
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
        LOBBY_TEST_GAMES.fourPlayers
      )
      gameId = fixture.gameId
      roomSession = lobby.track(fixture.session)
      playerSessions = await lobby.createPlayerSessions(
        playwright,
        roomSession,
        3
      )
      targetPlayerId = (await playerClaim(playerSessions[0]!, gameId, "Alice"))
        .playerId
      await playerClaim(playerSessions[1]!, gameId, "Bob")
      await playerClaim(playerSessions[2]!, gameId, "Cara")
    })

    test.describe("after another player joins the game", () => {
      let secondApprovalBody: unknown
      let finalApprovalBody: unknown

      test.beforeEach(async ({ playwright }) => {
        const path = gameApiPaths.removeVote(gameId, targetPlayerId)

        const firstApproval = await playerSessions[1]!.post(path)
        expect(firstApproval.status()).toBe(200)
        expect(await firstApproval.json()).toMatchObject({
          approvals: 1,
          requiredApprovals: 2,
        })

        const newPlayerSession = lobby.track(
          await createPlayerApiContext(playwright, roomSession)
        )
        await playerClaim(newPlayerSession, gameId, "Dan")

        const secondApproval = await playerSessions[2]!.post(path)
        expect(secondApproval.status()).toBe(200)
        secondApprovalBody = await secondApproval.json()

        const finalApproval = await newPlayerSession.post(path)
        expect(finalApproval.status()).toBe(200)
        finalApprovalBody = await finalApproval.json()
      })

      test("includes the new player in the required approval count", () => {
        expect(secondApprovalBody).toMatchObject({
          approvals: 2,
          requiredApprovals: 3,
          pending: true,
        })
      })

      test("requires the new player to approve before removal", () => {
        expect(finalApprovalBody).toMatchObject({
          targetPlayerId,
          approvals: 0,
          requiredApprovals: 0,
          pending: false,
          removed: true,
        })
      })
    })
  })
})
