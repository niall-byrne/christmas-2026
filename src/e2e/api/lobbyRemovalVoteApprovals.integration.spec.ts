import { expect, test } from "@/e2e/resources/test"
import { ApiErrorCode } from "@/contracts/game/api/data"
import { gameRead } from "@/e2e/resources/games"
import { teamCreate } from "@/e2e/resources/teams"
import { gameApiPaths } from "@/e2e/resources/gameApiPaths"
import { createLobbyTestHelpers } from "@/e2e/resources/lobbyTestHelpers"

test.describe("Removal vote approvals", () => {
  const lobby = createLobbyTestHelpers()

  test.afterEach(async () => lobby.dispose())

  test.describe("When an approval is submitted for a removal vote", () => {
    let scenario: Awaited<ReturnType<typeof lobby.createFourPlayerVoteScenario>>

    test.beforeEach(async ({ playwright }) => {
      scenario = await lobby.createFourPlayerVoteScenario(playwright)
    })

    test.describe("when the caller approves the same removal vote twice", () => {
      let callerPlayerId: string
      let before: Awaited<ReturnType<typeof gameRead>>
      let after: Awaited<ReturnType<typeof gameRead>>
      let firstApprovalBody: unknown
      let repeatedApprovalBody: unknown
      let state: ReturnType<typeof lobby.createStateInspector>
      let subscriber: Awaited<ReturnType<typeof lobby.createTrackedSubscriber>>

      test.beforeEach(async () => {
        const { callerSession, roomSession, gameId, targetPlayerId } = scenario
        const identityResponse = await callerSession.get(
          `${gameApiPaths.player(gameId)}/me`
        )
        expect(identityResponse.status()).toBe(200)
        callerPlayerId = (await identityResponse.json()).playerId
        await teamCreate(callerSession, gameId)
        expect(
          (await callerSession.post(gameApiPaths.ready(gameId))).status()
        ).toBe(200)
        before = await gameRead(roomSession, gameId)
        state = lobby.createStateInspector()
        subscriber = await lobby.createTrackedSubscriber(gameId)

        const path = gameApiPaths.removeVote(gameId, targetPlayerId)
        const firstApproval = await callerSession.post(path)
        expect(firstApproval.status()).toBe(200)
        firstApprovalBody = await firstApproval.json()
        const repeatedApproval = await callerSession.post(path)
        expect(repeatedApproval.status()).toBe(200)
        repeatedApprovalBody = await repeatedApproval.json()
        after = await gameRead(roomSession, gameId)
      })

      test("counts the caller's approval only once", () => {
        const expected = {
          approvals: 1,
          requiredApprovals: 3,
          pending: true,
          approved: true,
        }
        expect(firstApprovalBody).toMatchObject(expected)
        expect(repeatedApprovalBody).toMatchObject(expected)
      })

      test("preserves the game state and caller readiness", async () => {
        expect(after).toEqual(before)
        await expect(
          state.player(scenario.gameId, callerPlayerId)
        ).resolves.toMatchObject({ readiness: "ready" })
      })

      test("does not publish a game state change", async () => {
        expect(await subscriber.hasMessageAfterPing()).toBe(false)
      })
    })

    test("returns caller-specific approval status without a shared tally", async () => {
      const { callerSession, anotherSession, gameId, targetPlayerId } = scenario
      const path = gameApiPaths.removeVote(gameId, targetPlayerId)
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
        gameApiPaths.removeVote(gameId, targetPlayerId)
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
        gameApiPaths.removeVote(gameId, targetPlayerId)
      )

      expect(response.status()).toBe(401)
      expect(await response.json()).toMatchObject({
        error: ApiErrorCode.UNAUTHORIZED,
      })
    })

    test("reports inconsistent vote records as an internal error", async () => {
      const { callerSession, anotherSession, gameId, targetPlayerId } = scenario
      const path = gameApiPaths.removeVote(gameId, targetPlayerId)
      expect((await callerSession.post(path)).status()).toBe(200)

      const state = lobby.createStateInspector()
      await state.corruptRemovalVoteApprovals(gameId, targetPlayerId)

      const response = await anotherSession.get(path)
      expect(response.status()).toBe(500)
      expect(await response.json()).toMatchObject({
        error: ApiErrorCode.INTERNAL_SERVER_ERROR,
      })
    })
  })

  test.describe("When an approved removal vote is pending", () => {
    let scenario: Awaited<ReturnType<typeof lobby.createFourPlayerVoteScenario>>

    test.beforeEach(async ({ playwright }) => {
      scenario = await lobby.createFourPlayerVoteScenario(playwright)
      const { callerSession, gameId, targetPlayerId } = scenario
      const response = await callerSession.post(
        gameApiPaths.removeVote(gameId, targetPlayerId)
      )
      expect(response.status()).toBe(200)
    })

    test("expires approvals after five minutes", async () => {
      const { gameId, targetPlayerId } = scenario
      const voteState = await lobby
        .createStateInspector()
        .removalVote(gameId, targetPlayerId)
      const voteTtl = voteState.voteTtl
      const approvalsTtl = voteState.approvalsTtl
      expect(voteTtl).toBeGreaterThanOrEqual(290)
      expect(voteTtl).toBeLessThanOrEqual(300)
      expect(approvalsTtl).toBeGreaterThanOrEqual(290)
      expect(approvalsTtl).toBeLessThanOrEqual(300)
    })

    test("refreshes the vote expiry when another player approves", async () => {
      const { anotherSession, gameId, targetPlayerId } = scenario
      const path = gameApiPaths.removeVote(gameId, targetPlayerId)
      const state = lobby.createStateInspector()
      await state.setRemovalVoteTtl(gameId, targetPlayerId, 100)

      const approval = await anotherSession.post(path)
      expect(approval.status()).toBe(200)
      const voteState = await state.removalVote(gameId, targetPlayerId)
      expect(voteState.voteTtl).toBeGreaterThan(200)
      expect(voteState.approvalsTtl).toBeGreaterThan(200)
    })

    test("does not refresh vote or approval TTL when reading status", async () => {
      const { callerSession, gameId, targetPlayerId } = scenario
      const voteTtlSeconds = 120
      const approvalsTtlSeconds = 120
      const state = lobby.createStateInspector()
      await state.setRemovalVoteTtl(
        gameId,
        targetPlayerId,
        Math.min(voteTtlSeconds, approvalsTtlSeconds)
      )

      const response = await callerSession.get(
        gameApiPaths.removeVote(gameId, targetPlayerId)
      )
      expect(response.status()).toBe(200)
      expect(await response.json()).toMatchObject({
        targetPlayerId,
        pending: true,
        approved: true,
      })

      const voteState = await state.removalVote(gameId, targetPlayerId)
      const voteTtlAfter = voteState.voteTtl
      const approvalsTtlAfter = voteState.approvalsTtl
      expect(voteTtlAfter).toBeGreaterThan(0)
      expect(approvalsTtlAfter).toBeGreaterThan(0)
      expect(voteTtlAfter).toBeLessThanOrEqual(voteTtlSeconds)
      expect(approvalsTtlAfter).toBeLessThanOrEqual(approvalsTtlSeconds)
    })

    test("allows a new vote after the previous vote expires", async () => {
      const { anotherSession, gameId, targetPlayerId } = scenario
      const path = gameApiPaths.removeVote(gameId, targetPlayerId)
      const state = lobby.createStateInspector()
      await state.setRemovalVoteTtl(gameId, targetPlayerId, 1)
      await expect
        .poll(async () => {
          const voteState = await state.removalVote(gameId, targetPlayerId)
          return voteState.exists && voteState.approvalsExist
        })
        .toBe(false)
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
      const state = lobby.createStateInspector()
      await state.setRemovalVoteTtl(gameId, targetPlayerId, 1)
      await expect
        .poll(async () => {
          const voteState = await state.removalVote(gameId, targetPlayerId)
          return !voteState.exists && !voteState.approvalsExist
        })
        .toBe(true)

      const response = await callerSession.get(
        gameApiPaths.removeVote(gameId, targetPlayerId)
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
    let scenario: Awaited<ReturnType<typeof lobby.createFourPlayerVoteScenario>>

    test.beforeEach(async ({ playwright }) => {
      scenario = await lobby.createFourPlayerVoteScenario(playwright)
      const { callerSession, anotherSession, gameId, targetPlayerId } = scenario
      const path = gameApiPaths.removeVote(gameId, targetPlayerId)
      expect((await callerSession.post(path)).status()).toBe(200)
      expect((await anotherSession.post(path)).status()).toBe(200)
    })

    test.describe("when the caller cancels their approval", () => {
      let cancellationStatus: number
      let cancellationBody: unknown
      let statusBody: unknown
      let nextApprovalBody: unknown

      test.beforeEach(async () => {
        const { callerSession, fourthSession, gameId, targetPlayerId } =
          scenario
        const path = gameApiPaths.removeVote(gameId, targetPlayerId)
        const cancellation = await callerSession.delete(path)
        cancellationStatus = cancellation.status()
        cancellationBody = await cancellation.json()
        const status = await callerSession.get(path)
        expect(status.status()).toBe(200)
        statusBody = await status.json()
        const nextApproval = await fourthSession.post(path)
        expect(nextApproval.status()).toBe(200)
        nextApprovalBody = await nextApproval.json()
      })

      test("removes only the caller's approval", () => {
        expect(cancellationStatus).toBe(200)
        expect(cancellationBody).toMatchObject({
          pending: true,
          approved: false,
        })
        expect(statusBody).toEqual({
          targetPlayerId: scenario.targetPlayerId,
          pending: true,
          approved: false,
        })
      })

      test("allows another player to approve the still-pending vote", () => {
        expect(nextApprovalBody).toMatchObject({
          approvals: 2,
          requiredApprovals: 3,
          pending: true,
        })
      })
    })
  })

  test.describe("When cancelling a removal vote with no approvals", () => {
    let scenario: Awaited<ReturnType<typeof lobby.createFourPlayerVoteScenario>>

    test.beforeEach(async ({ playwright }) => {
      scenario = await lobby.createFourPlayerVoteScenario(playwright)
    })

    test("leaves the vote absent", async () => {
      const { callerSession, gameId, targetPlayerId } = scenario
      const response = await callerSession.delete(
        gameApiPaths.removeVote(gameId, targetPlayerId)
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
      const path = gameApiPaths.removeVote(gameId, targetPlayerId)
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
    let scenario: Awaited<ReturnType<typeof lobby.createFourPlayerVoteScenario>>

    test.beforeEach(async ({ playwright }) => {
      scenario = await lobby.createFourPlayerVoteScenario(playwright)
    })

    test("does not allow a player to approve their own removal", async () => {
      const { targetSession, gameId, targetPlayerId } = scenario
      const response = await targetSession.post(
        gameApiPaths.removeVote(gameId, targetPlayerId)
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
        gameApiPaths.removeVote(gameId, "000000000000000000000000")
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
        gameApiPaths.removeVote(gameId, "000000000000000000000000")
      )

      expect(response.status()).toBe(404)
      expect(await response.json()).toMatchObject({
        error: ApiErrorCode.PLAYER_NOT_FOUND,
      })
    })
  })
})
