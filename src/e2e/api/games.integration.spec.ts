import { expect, test } from "@/e2e/resources/test"
import type { APIRequestContext } from "@playwright/test"
import { ApiErrorCode } from "@/contracts/game/api/data"
import {
  createApiContext,
  createPlayerApiContext,
  type PlaywrightTestHost,
} from "@/e2e/resources/api"
import { gameCreate, gameRead } from "@/e2e/resources/games"
import { TEST_FIXTURES } from "@/e2e/resources/fixtures"
import { teamCreate } from "@/e2e/resources/teams"

test.describe("Full game lifecycle", () => {
  let scenario: {
    creator: APIRequestContext
    session: APIRequestContext
    additionalSessions: APIRequestContext[]
  }

  test.beforeEach(async ({ playwright }) => {
    scenario = {
      creator: await createApiContext(playwright),
      session: await createApiContext(playwright),
      additionalSessions: [],
    }
  })

  test.afterEach(async () => {
    await Promise.all(
      scenario.additionalSessions.map((session) => session.dispose())
    )
    await scenario.creator.dispose()
    await scenario.session.dispose()
  })

  async function createJoinedGame() {
    const { creator, session } = scenario
    const { gameId } = await gameCreate(creator)
    const response = await session.post(`/api/v1/games/${gameId}/join`, {
      data: { password: TEST_FIXTURES.game.password },
    })
    expect(response.status()).toBe(200)
    return { gameId, session }
  }

  async function createAssignedPlayer(playwright: PlaywrightTestHost) {
    const { gameId, session } = await createJoinedGame()
    const teamCreatorSession = await createPlayerApiContext(playwright, session)
    scenario.additionalSessions.push(teamCreatorSession)
    const { teamId } = await teamCreate(teamCreatorSession, gameId)
    const claim = await session.post(`/api/v1/games/${gameId}/players`, {
      data: TEST_FIXTURES.player,
    })
    expect(claim.status()).toBe(201)
    const { playerId } = (await claim.json()) as { playerId: string }
    const assignment = await session.post(
      `/api/v1/games/${gameId}/teams/${teamId}/players`
    )
    expect(assignment.status()).toBe(200)
    return { gameId, session, teamId, playerId }
  }

  test.describe("when a joined game is renamed", () => {
    let gameId: string
    let session: APIRequestContext
    let responseStatus: number
    let state: Awaited<ReturnType<typeof gameRead>>

    test.beforeEach(async () => {
      const joinedGame = await createJoinedGame()
      gameId = joinedGame.gameId
      session = joinedGame.session
      const response = await session.patch(`/api/v1/games/${gameId}`, {
        data: { name: "Integrated Playwright game" },
      })
      responseStatus = response.status()
      state = await gameRead(session, gameId)
    })

    test("persists the updated game name", () => {
      expect(responseStatus).toBe(200)
      expect(state).toMatchObject({
        gameId,
        name: "Integrated Playwright game",
      })
    })
  })

  test.describe("when a player joins a team", () => {
    let gameId: string
    let session: APIRequestContext
    let teamId: string
    let playerId: string
    let state: Awaited<ReturnType<typeof gameRead>>

    test.beforeEach(async ({ playwright }) => {
      const assignment = await createAssignedPlayer(playwright)
      gameId = assignment.gameId
      session = assignment.session
      teamId = assignment.teamId
      playerId = assignment.playerId
      state = await gameRead(session, gameId)
    })

    test("persists the player's unready team assignment", () => {
      expect(state.teams).toEqual([
        {
          teamId,
          name: TEST_FIXTURES.team.name,
          color: TEST_FIXTURES.team.color.toLowerCase(),
          score: 0,
          players: [
            { playerId, name: TEST_FIXTURES.player.name, ready: false },
          ],
        },
      ])
    })
  })

  test.describe("when an assigned player marks ready", () => {
    let gameId: string
    let session: APIRequestContext
    let teamId: string
    let playerId: string
    let responseStatus: number
    let state: Awaited<ReturnType<typeof gameRead>>

    test.beforeEach(async ({ playwright }) => {
      const assignment = await createAssignedPlayer(playwright)
      gameId = assignment.gameId
      session = assignment.session
      teamId = assignment.teamId
      playerId = assignment.playerId
      const response = await session.post(
        `/api/v1/games/${gameId}/players/ready`
      )
      responseStatus = response.status()
      state = await gameRead(session, gameId)
    })

    test("persists the player's ready state", () => {
      expect(responseStatus).toBe(200)
      expect(state.teams).toMatchObject([
        { teamId, players: [{ playerId, ready: true }] },
      ])
    })
  })

  test.describe("when an assigned player marks not ready", () => {
    let gameId: string
    let session: APIRequestContext
    let teamId: string
    let playerId: string
    let responseStatus: number
    let state: Awaited<ReturnType<typeof gameRead>>

    test.beforeEach(async ({ playwright }) => {
      const assignment = await createAssignedPlayer(playwright)
      gameId = assignment.gameId
      session = assignment.session
      teamId = assignment.teamId
      playerId = assignment.playerId
      expect(
        (await session.post(`/api/v1/games/${gameId}/players/ready`)).status()
      ).toBe(200)
      const response = await session.delete(
        `/api/v1/games/${gameId}/players/ready`
      )
      responseStatus = response.status()
      state = await gameRead(session, gameId)
    })

    test("persists the player's unready state", () => {
      expect(responseStatus).toBe(200)
      expect(state.teams).toMatchObject([
        { teamId, players: [{ playerId, ready: false }] },
      ])
    })
  })

  test.describe("when a team score is updated", () => {
    let gameId: string
    let session: APIRequestContext
    let teamId: string
    let responseStatus: number
    let state: Awaited<ReturnType<typeof gameRead>>

    test.beforeEach(async ({ playwright }) => {
      const assignment = await createAssignedPlayer(playwright)
      gameId = assignment.gameId
      session = assignment.session
      teamId = assignment.teamId
      const response = await session.patch(
        `/api/v1/games/${gameId}/teams/${teamId}/score`,
        { data: { delta: 7 } }
      )
      responseStatus = response.status()
      state = await gameRead(session, gameId)
    })

    test("persists the updated score", () => {
      expect(responseStatus).toBe(200)
      expect(state.teams).toMatchObject([{ teamId, score: 7 }])
    })
  })

  test.describe("when a player leaves their team", () => {
    let gameId: string
    let session: APIRequestContext
    let teamId: string
    let playerId: string
    let responseStatus: number
    let state: Awaited<ReturnType<typeof gameRead>>

    test.beforeEach(async ({ playwright }) => {
      const assignment = await createAssignedPlayer(playwright)
      gameId = assignment.gameId
      session = assignment.session
      teamId = assignment.teamId
      playerId = assignment.playerId
      const response = await session.delete(
        `/api/v1/games/${gameId}/teams/${teamId}/players`
      )
      responseStatus = response.status()
      state = await gameRead(session, gameId)
    })

    test("returns the player to the unassigned lobby", () => {
      expect(responseStatus).toBe(200)
      expect(state).toMatchObject({
        gameId,
        teams: [],
        unassignedPlayers: [
          { playerId, name: TEST_FIXTURES.player.name, ready: false },
        ],
      })
    })
  })

  test.describe("when deleting a team with ready players", () => {
    let revisionBeforeDelete: number
    let gameAfterDelete: Awaited<ReturnType<typeof gameRead>>
    let deletionStatus: number
    let duplicateClaimStatus: number
    let duplicateClaimBody: unknown

    test.beforeEach(async ({ playwright }) => {
      const { creator, session, additionalSessions } = scenario
      const { gameId } = await gameCreate(creator)
      const joinResponse = await session.post(`/api/v1/games/${gameId}/join`, {
        data: { password: TEST_FIXTURES.game.password },
      })
      expect(joinResponse.status()).toBe(200)
      const secondPlayerSession = await createPlayerApiContext(
        playwright,
        session
      )
      additionalSessions.push(secondPlayerSession)
      const firstClaim = await session.post(`/api/v1/games/${gameId}/players`, {
        data: { name: "Alice" },
      })
      expect(firstClaim.status()).toBe(201)
      const teamResponse = await session.post(`/api/v1/games/${gameId}/teams`, {
        data: TEST_FIXTURES.team,
      })
      expect(teamResponse.status()).toBe(201)
      const { teamId } = (await teamResponse.json()) as { teamId: string }
      const secondClaim = await secondPlayerSession.post(
        `/api/v1/games/${gameId}/players`,
        { data: { name: "Bob" } }
      )
      expect(secondClaim.status()).toBe(201)

      for (const playerSession of [session, secondPlayerSession]) {
        const assignment = await playerSession.post(
          `/api/v1/games/${gameId}/teams/${teamId}/players`
        )
        expect(assignment.status()).toBe(200)
        const ready = await playerSession.post(
          `/api/v1/games/${gameId}/players/ready`
        )
        expect(ready.status()).toBe(200)
      }

      revisionBeforeDelete = (await gameRead(session, gameId)).revision
      const deletion = await session.delete(
        `/api/v1/games/${gameId}/teams/${teamId}`
      )
      deletionStatus = deletion.status()
      gameAfterDelete = await gameRead(session, gameId)

      const retrySession = await createPlayerApiContext(playwright, session)
      additionalSessions.push(retrySession)
      const duplicateClaim = await retrySession.post(
        `/api/v1/games/${gameId}/players`,
        { data: { name: "Alice" } }
      )
      duplicateClaimStatus = duplicateClaim.status()
      duplicateClaimBody = await duplicateClaim.json()
    })

    test("returns players to the unassigned lobby and increments revision", () => {
      expect(deletionStatus).toBe(200)
      expect(gameAfterDelete).toMatchObject({
        revision: revisionBeforeDelete + 1,
        teams: [],
        unassignedPlayers: expect.arrayContaining([
          expect.objectContaining({ name: "Alice", ready: false }),
          expect.objectContaining({ name: "Bob", ready: false }),
        ]),
      })
    })

    test("keeps the player names claimed after team deletion", () => {
      expect(duplicateClaimStatus).toBe(409)
      expect(duplicateClaimBody).toMatchObject({
        error: ApiErrorCode.NAME_NOT_AVAILABLE,
      })
    })
  })
})
