import { expect, test } from "@/e2e/resources/test"
import type { APIRequestContext } from "@playwright/test"
import { GAME_COMPLETE_LEVEL } from "@/contracts/game/api/data"
import {
  createApiContext,
  createPlayerApiContext,
  type PlaywrightTestHost,
} from "@/e2e/resources/api"
import { gameCreate, gameRead } from "@/e2e/resources/games"
import { TEST_FIXTURES } from "@/e2e/resources/fixtures"
import { playerClaim } from "@/e2e/resources/players"
import { teamCreate } from "@/e2e/resources/teams"
import { redisKeys } from "@/game/api/redis/redisKeys"
import {
  assignLevelTwoRoles,
  createLevelTwoScenario,
  type LevelTwoScenario,
} from "@/e2e/resources/levelTwoTestHelpers"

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

  async function createAssignedPlayers(
    playwright: PlaywrightTestHost,
    gameId: string,
    session: APIRequestContext
  ) {
    const teamCreatorSession = await createPlayerApiContext(playwright, session)
    scenario.additionalSessions.push(teamCreatorSession)
    const { teamId } = await teamCreate(teamCreatorSession, gameId)
    const firstPlayer = await playerClaim(
      session,
      gameId,
      TEST_FIXTURES.player.name
    )
    expect(
      (
        await session.post(`/api/v1/games/${gameId}/teams/${teamId}/players`)
      ).status()
    ).toBe(200)
    const secondPlayerSession = await createPlayerApiContext(
      playwright,
      session
    )
    scenario.additionalSessions.push(secondPlayerSession)
    const secondPlayer = await playerClaim(secondPlayerSession, gameId, "Bob")
    expect(
      (
        await secondPlayerSession.post(
          `/api/v1/games/${gameId}/teams/${teamId}/players`
        )
      ).status()
    ).toBe(200)

    return {
      teamId,
      playerIds: [firstPlayer.playerId, secondPlayer.playerId],
      playerSessions: [session, secondPlayerSession],
    }
  }

  async function readyGame(
    gameId: string,
    session: APIRequestContext,
    playerSessions: APIRequestContext[]
  ) {
    const rename = await session.patch(`/api/v1/games/${gameId}`, {
      data: { name: "Integrated Playwright game" },
    })
    expect(rename.status()).toBe(200)

    for (const playerSession of playerSessions) {
      expect(
        (
          await playerSession.post(`/api/v1/games/${gameId}/players/ready`)
        ).status()
      ).toBe(200)
    }

    return gameRead(session, gameId)
  }

  async function createReadyGame(playwright: PlaywrightTestHost) {
    const { gameId, session } = await createJoinedGame()
    const assigned = await createAssignedPlayers(playwright, gameId, session)
    const readyState = await readyGame(gameId, session, assigned.playerSessions)
    return { gameId, session, ...assigned, readyState }
  }

  async function startGame(
    gameId: string,
    session: APIRequestContext,
    revision: number
  ) {
    return session.patch(`/api/v1/games/${gameId}`, {
      data: { level: 1, expectedRevision: revision },
    })
  }

  test.describe("When creating a ready game", () => {
    let game: Awaited<ReturnType<typeof createReadyGame>>

    test.beforeEach(async ({ playwright }) => {
      game = await createReadyGame(playwright)
    })

    test("assigns and readies both players on their team", () => {
      expect(game.readyState).toMatchObject({
        game: { name: "Integrated Playwright game", currentLevel: 0 },
        players: expect.arrayContaining([
          {
            playerId: game.playerIds[0],
            name: TEST_FIXTURES.player.name,
            teamId: game.teamId,
          },
          {
            playerId: game.playerIds[1],
            name: "Bob",
            teamId: game.teamId,
          },
        ]),
        lobby: {
          readinessByPlayerId: {
            [game.playerIds[0]!]: true,
            [game.playerIds[1]!]: true,
          },
        },
      })
    })
  })

  test.describe("When starting a ready game", () => {
    let game: Awaited<ReturnType<typeof createReadyGame>>
    let responseStatus: number
    let startedState: Awaited<ReturnType<typeof gameRead>>

    test.beforeEach(async ({ playwright }) => {
      game = await createReadyGame(playwright)

      const response = await startGame(
        game.gameId,
        game.session,
        game.readyState.game.revision
      )
      responseStatus = response.status()
      startedState = await gameRead(game.session, game.gameId)
    })

    test("starts the game", () => {
      expect(responseStatus).toBe(200)
      expect(startedState).toMatchObject({
        game: {
          gameId: game.gameId,
          name: "Integrated Playwright game",
          currentLevel: 1,
        },
      })
    })
  })

  test.describe("When completing a started game", () => {
    let levelTwoGame: LevelTwoScenario | null = null
    let completionStatus: number
    let completionBody: unknown
    let completedState: Awaited<ReturnType<typeof gameRead>>

    test.afterEach(async () => {
      await levelTwoGame?.dispose()
    })

    test.beforeEach(async ({ playwright }) => {
      levelTwoGame = await createLevelTwoScenario(playwright)

      await assignLevelTwoRoles(levelTwoGame)

      const now = Date.now()
      await levelTwoGame.redis.hset(
        redisKeys.levelTwo(levelTwoGame.gameId),
        "roundStatus",
        "level_complete",
        "roundStartedAt",
        new Date(now - 120_000).toISOString(),
        "roundEndsAt",
        new Date(now).toISOString(),
        "completedAt",
        new Date(now).toISOString()
      )

      const beforeCompletion = await gameRead(
        levelTwoGame.roomSession,
        levelTwoGame.gameId
      )
      expect(beforeCompletion.game.currentLevel).toBe(2)

      const completion = await levelTwoGame.roomSession.patch(
        `/api/v1/games/${levelTwoGame.gameId}`,
        {
          data: { level: GAME_COMPLETE_LEVEL },
        }
      )
      completionStatus = completion.status()
      completionBody = await completion.json()
      completedState = await gameRead(
        levelTwoGame.roomSession,
        levelTwoGame.gameId
      )
    })

    test("completes the game", () => {
      expect(completionStatus, JSON.stringify(completionBody)).toBe(200)
      expect(completionBody).toMatchObject({
        gameId: levelTwoGame!.gameId,
        level: GAME_COMPLETE_LEVEL,
      })
      expect(completedState).toMatchObject({
        game: {
          gameId: levelTwoGame!.gameId,
          currentLevel: GAME_COMPLETE_LEVEL,
        },
      })
    })
  })
})
