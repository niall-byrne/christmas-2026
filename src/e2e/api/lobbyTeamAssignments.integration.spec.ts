import { expect, test } from "@/e2e/resources/test"
import { type APIRequestContext } from "@playwright/test"
import { ApiErrorCode } from "@/contracts/game/api/data"
import { gameSessionCreate, gameRead } from "@/e2e/resources/games"
import { playerClaim } from "@/e2e/resources/players"
import { teamCreate } from "@/e2e/resources/teams"
import { PlayerIdSchema } from "@/schemas/game/api"
import { gameApiPaths } from "@/e2e/resources/gameApiPaths"
import {
  createLobbyTestHelpers,
  LOBBY_TEST_GAMES,
} from "@/e2e/resources/lobbyTestHelpers"

test.describe("Lobby team assignments", () => {
  const lobby = createLobbyTestHelpers()
  type StateInspector = ReturnType<typeof lobby.createStateInspector>
  type PlayerPersistenceState = Awaited<ReturnType<StateInspector["player"]>>

  test.afterEach(async () => lobby.dispose())

  async function createFullTeamScenario(
    playwright: Parameters<typeof gameSessionCreate>[0]
  ) {
    const fixture = await gameSessionCreate(
      playwright,
      LOBBY_TEST_GAMES.threePlayers
    )
    const gameId = fixture.gameId
    const roomSession = lobby.track(fixture.session)
    const [firstPlayerSession, secondPlayerSession, thirdSession] =
      await lobby.createPlayerSessions(playwright, roomSession, 3)
    const thirdPlayerSession = thirdSession!

    const firstTeamId = (await teamCreate(roomSession, gameId)).teamId
    const secondTeamId = (await teamCreate(roomSession, gameId)).teamId
    const firstPlayerId = (
      await playerClaim(firstPlayerSession!, gameId, "Alice")
    ).playerId
    await playerClaim(secondPlayerSession!, gameId, "Bob")
    const thirdPlayerId = (
      await playerClaim(thirdPlayerSession, gameId, "Cara")
    ).playerId

    expect(
      (
        await firstPlayerSession!.post(
          gameApiPaths.teamPlayers(gameId, firstTeamId)
        )
      ).status()
    ).toBe(200)
    expect(
      (
        await secondPlayerSession!.post(
          gameApiPaths.teamPlayers(gameId, firstTeamId)
        )
      ).status()
    ).toBe(200)

    return {
      gameId,
      roomSession,
      thirdPlayerSession,
      firstTeamId,
      secondTeamId,
      firstPlayerId,
      thirdPlayerId,
    }
  }

  test.describe("When a team is full", () => {
    test.describe("when a third player tries to join the full team", () => {
      let scenario: Awaited<ReturnType<typeof createFullTeamScenario>>
      let responseStatus: number
      let responseBody: unknown
      let game: Awaited<ReturnType<typeof gameRead>>
      let revisionBeforeAssignment: number

      test.beforeEach(async ({ playwright }) => {
        scenario = await createFullTeamScenario(playwright)
        revisionBeforeAssignment = (
          await gameRead(scenario.roomSession, scenario.gameId)
        ).revision

        const response = await scenario.thirdPlayerSession.post(
          gameApiPaths.teamPlayers(scenario.gameId, scenario.firstTeamId)
        )
        responseStatus = response.status()
        responseBody = await response.json()
        game = await gameRead(scenario.roomSession, scenario.gameId)
      })

      test("rejects the assignment with TEAM_FULL", () => {
        expect(responseStatus).toBe(409)
        expect(responseBody).toMatchObject({
          error: ApiErrorCode.TEAM_FULL,
        })
      })

      test("leaves all player assignments and the revision unchanged", () => {
        expect(game.revision).toBe(revisionBeforeAssignment)
        expect(
          game.teams.find(
            ({ teamId }: { teamId: string }) => teamId === scenario.firstTeamId
          )?.players
        ).toEqual(
          expect.arrayContaining([
            {
              playerId: scenario.firstPlayerId,
              name: "Alice",
              ready: false,
            },
            expect.objectContaining({ name: "Bob" }),
          ])
        )
        expect(
          game.teams.find(
            ({ teamId }: { teamId: string }) => teamId === scenario.secondTeamId
          )?.players
        ).toEqual([])
        expect(game.unassignedPlayers).toEqual([
          expect.objectContaining({ name: "Cara" }),
        ])
      })
    })

    test.describe("when a solo source player switches into a full team", () => {
      let scenario: Awaited<ReturnType<typeof createFullTeamScenario>>
      let playerBefore: PlayerPersistenceState
      let revisionBeforeSwitch: number
      let responseStatus: number
      let responseBody: unknown
      let state: Awaited<ReturnType<typeof gameRead>>
      let stateInspector: StateInspector

      test.beforeEach(async ({ playwright }) => {
        scenario = await createFullTeamScenario(playwright)
        expect(
          (
            await scenario.thirdPlayerSession.post(
              gameApiPaths.teamPlayers(scenario.gameId, scenario.secondTeamId)
            )
          ).status()
        ).toBe(200)
        stateInspector = lobby.createStateInspector()
        playerBefore = await stateInspector.player(
          scenario.gameId,
          scenario.thirdPlayerId
        )
        revisionBeforeSwitch = (
          await gameRead(scenario.roomSession, scenario.gameId)
        ).revision

        const response = await scenario.thirdPlayerSession.post(
          gameApiPaths.teamPlayers(scenario.gameId, scenario.firstTeamId)
        )
        responseStatus = response.status()
        responseBody = await response.json()
        state = await gameRead(scenario.roomSession, scenario.gameId)
      })

      test("rejects the switch because the destination team is full", () => {
        expect(responseStatus).toBe(409)
        expect(responseBody).toMatchObject({
          error: ApiErrorCode.TEAM_FULL,
        })
      })

      test("keeps both teams and the player's assignment unchanged", async () => {
        expect(state.revision).toBe(revisionBeforeSwitch)
        expect(
          state.teams.find(
            ({ teamId }: { teamId: string }) => teamId === scenario.secondTeamId
          )?.players
        ).toEqual([
          expect.objectContaining({ playerId: scenario.thirdPlayerId }),
        ])
        expect(
          state.teams.find(
            ({ teamId }: { teamId: string }) => teamId === scenario.firstTeamId
          )?.players
        ).toHaveLength(2)
        expect(
          await stateInspector.player(scenario.gameId, scenario.thirdPlayerId)
        ).toEqual(playerBefore)
      })

      test("preserves the source team's membership and reservations", async () => {
        const sourceTeamState = await stateInspector.team(
          scenario.gameId,
          scenario.secondTeamId
        )
        const destinationTeamState = await stateInspector.team(
          scenario.gameId,
          scenario.firstTeamId
        )
        expect(sourceTeamState).toMatchObject({
          exists: true,
          members: [scenario.thirdPlayerId],
          registered: true,
          nameReserved: true,
          colorReserved: true,
        })
        expect(destinationTeamState.members).toHaveLength(2)
      })
    })
  })

  async function createPlayerSwitchScenario(
    playwright: Parameters<typeof gameSessionCreate>[0]
  ) {
    const fixture = await gameSessionCreate(playwright)
    const gameId = fixture.gameId
    const roomSession = lobby.track(fixture.session)
    const [createdPlayerSession] = await lobby.createPlayerSessions(
      playwright,
      roomSession,
      1
    )
    const playerSession = createdPlayerSession!
    const firstTeamId = (await teamCreate(roomSession, gameId)).teamId
    const secondTeamId = (await teamCreate(roomSession, gameId)).teamId
    const state = lobby.createStateInspector()
    const playerId = (await playerClaim(playerSession, gameId, "Alice"))
      .playerId
    expect(
      (
        await playerSession.post(gameApiPaths.teamPlayers(gameId, firstTeamId))
      ).status()
    ).toBe(200)
    expect(
      (await playerSession.post(gameApiPaths.ready(gameId))).status()
    ).toBe(200)

    return {
      gameId,
      roomSession,
      playerSession,
      playerId,
      firstTeamId,
      secondTeamId,
      state,
    }
  }

  test.describe("When a player switches teams", () => {
    test.describe("when the player switches from their only member team", () => {
      let scenario: Awaited<ReturnType<typeof createPlayerSwitchScenario>>
      let revisionBeforeSwitch: number
      let assignmentStatus: number
      let assignmentBody: unknown
      let state: Awaited<ReturnType<typeof gameRead>>

      test.beforeEach(async ({ playwright }) => {
        scenario = await createPlayerSwitchScenario(playwright)
        revisionBeforeSwitch = (
          await gameRead(scenario.roomSession, scenario.gameId)
        ).revision

        const assignment = await scenario.playerSession.post(
          gameApiPaths.teamPlayers(scenario.gameId, scenario.secondTeamId)
        )
        assignmentStatus = assignment.status()
        assignmentBody = await assignment.json()
        state = await gameRead(scenario.roomSession, scenario.gameId)
      })

      test("assigns the player to the destination and resets readiness", () => {
        expect(assignmentStatus).toBe(200)
        expect(assignmentBody).toMatchObject({
          playerId: scenario.playerId,
          teamId: scenario.secondTeamId,
          ready: false,
        })
        expect(state.revision).toBe(revisionBeforeSwitch + 1)
        expect(
          state.teams.find(
            ({ teamId }: { teamId: string }) => teamId === scenario.secondTeamId
          )?.players
        ).toEqual([
          expect.objectContaining({
            playerId: scenario.playerId,
            ready: false,
          }),
        ])
      })

      test("deletes the empty old team and releases its reservations", async () => {
        expect(assignmentStatus).toBe(200)
        expect(
          state.teams.find(
            ({ teamId }: { teamId: string }) => teamId === scenario.firstTeamId
          )
        ).toBeUndefined()
        expect(
          await scenario.state.team(scenario.gameId, scenario.firstTeamId)
        ).toMatchObject({
          exists: false,
          registered: false,
          nameReserved: false,
          colorReserved: false,
        })
      })
    })

    test.describe("when the old team has a legacy Unicode name", () => {
      let scenario: Awaited<ReturnType<typeof createPlayerSwitchScenario>>
      let responseStatus: number
      let state: Awaited<ReturnType<typeof gameRead>>

      test.beforeEach(async ({ playwright }) => {
        scenario = await createPlayerSwitchScenario(playwright)
        await scenario.state.setLegacyTeamName(
          scenario.gameId,
          scenario.firstTeamId,
          "NORTH\u00a0STAR",
          "north star"
        )

        const response = await scenario.playerSession.post(
          gameApiPaths.teamPlayers(scenario.gameId, scenario.secondTeamId)
        )
        responseStatus = response.status()
        state = await gameRead(scenario.roomSession, scenario.gameId)
      })

      test("deletes the team and releases its canonical reservations", async () => {
        expect(responseStatus).toBe(200)
        expect(
          state.teams.find(
            ({ teamId }: { teamId: string }) => teamId === scenario.firstTeamId
          )
        ).toBeUndefined()
        expect(
          await scenario.state.team(scenario.gameId, scenario.firstTeamId)
        ).toMatchObject({
          exists: false,
          registered: false,
          nameReserved: false,
          colorReserved: false,
        })
      })
    })

    test.describe("when another member remains on the old team", () => {
      let scenario: Awaited<ReturnType<typeof createPlayerSwitchScenario>>
      let remainingPlayerId: string
      let revisionBeforeSwitch: number
      let responseStatus: number
      let state: Awaited<ReturnType<typeof gameRead>>

      test.beforeEach(async ({ playwright }) => {
        scenario = await createPlayerSwitchScenario(playwright)
        const remainingPlayerSession = (
          await lobby.createPlayerSessions(playwright, scenario.roomSession, 1)
        )[0]!
        remainingPlayerId = (
          await playerClaim(remainingPlayerSession, scenario.gameId, "Bob")
        ).playerId
        expect(
          (
            await remainingPlayerSession.post(
              gameApiPaths.teamPlayers(scenario.gameId, scenario.firstTeamId)
            )
          ).status()
        ).toBe(200)
        revisionBeforeSwitch = (
          await gameRead(scenario.roomSession, scenario.gameId)
        ).revision

        const response = await scenario.playerSession.post(
          gameApiPaths.teamPlayers(scenario.gameId, scenario.secondTeamId)
        )
        responseStatus = response.status()
        state = await gameRead(scenario.roomSession, scenario.gameId)
      })

      test("moves the player and preserves the remaining team member", () => {
        expect(responseStatus).toBe(200)
        expect(state.revision).toBe(revisionBeforeSwitch + 1)
        expect(
          state.teams.find(
            ({ teamId }: { teamId: string }) => teamId === scenario.firstTeamId
          )?.players
        ).toEqual([expect.objectContaining({ playerId: remainingPlayerId })])
      })

      test("keeps the old team's reservations", async () => {
        expect(
          await scenario.state.team(scenario.gameId, scenario.firstTeamId)
        ).toMatchObject({
          exists: true,
          registered: true,
          nameReserved: true,
          colorReserved: true,
        })
      })
    })
  })

  test.describe("Idempotent team assignment", () => {
    let gameId: string
    let session: APIRequestContext
    let teamId: string

    test.beforeEach(async ({ playwright }) => {
      const fixture = await gameSessionCreate(playwright)
      gameId = fixture.gameId
      session = lobby.track(fixture.session)
      teamId = (await teamCreate(session, gameId)).teamId
      const { playerId } = await playerClaim(session, gameId)
      expect(PlayerIdSchema.safeParse(playerId).success).toBe(true)
      expect(
        (await session.post(gameApiPaths.teamPlayers(gameId, teamId))).status()
      ).toBe(200)
    })

    test("does not mutate or publish when the player joins the same team again", async () => {
      const before = await gameRead(session, gameId)
      const subscriber = await lobby.createTrackedSubscriber(gameId)

      const response = await session.post(
        gameApiPaths.teamPlayers(gameId, teamId)
      )

      expect(response.status()).toBe(200)
      expect(await response.json()).toMatchObject({ teamId })
      expect(await gameRead(session, gameId)).toEqual(before)
      expect(await subscriber.hasMessageAfterPing()).toBe(false)
    })
  })
})
