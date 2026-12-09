import { expect, test } from "@/e2e/resources/test"
import { type APIRequestContext } from "@playwright/test"
import {
  type GameReadResponse,
  type TeamState,
} from "@/contracts/game/api/data"
import { ApiErrorCode, GameEventType } from "@/contracts/game/api/data"
import { createPlayerApiContext } from "@/e2e/resources/api"
import { gameSessionCreate, gameRead } from "@/e2e/resources/games"
import { playerClaim } from "@/e2e/resources/players"
import { teamCreate } from "@/e2e/resources/teams"
import { gameApiPaths } from "@/e2e/resources/gameApiPaths"
import {
  createLobbyTestHelpers,
  LOBBY_TEST_GAMES,
} from "@/e2e/resources/lobbyTestHelpers"

test.describe("Removal vote outcomes", () => {
  const lobby = createLobbyTestHelpers()
  type StateInspector = ReturnType<typeof lobby.createStateInspector>
  type PlayerPersistenceState = Awaited<ReturnType<StateInspector["player"]>>

  test.afterEach(async () => lobby.dispose())

  test.describe("When a removal vote removes players", () => {
    let gameId: string
    let roomSession: APIRequestContext
    let playerSessions: APIRequestContext[]
    let playerIds: Record<string, string>
    let firstTeamId: string
    let secondTeamId: string
    let persistence: StateInspector
    let revisionBeforeRemoval: number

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
        4
      )
      firstTeamId = (await teamCreate(roomSession, gameId)).teamId
      secondTeamId = (await teamCreate(roomSession, gameId)).teamId
      const names = ["Alice", "Bob", "Cara", "Dan"]
      playerIds = await lobby.claimNamedPlayers(playerSessions, gameId, names)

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
              gameApiPaths.teamPlayers(gameId, teamId)
            )
          ).status()
        ).toBe(200)
        expect(
          (
            await playerSessions[playerIndex]!.post(gameApiPaths.ready(gameId))
          ).status()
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
              gameApiPaths.removeVote(gameId, playerIds[targetName]!)
            )
          ).status()
        ).toBe(200)
      }

      persistence = lobby.createStateInspector()
      revisionBeforeRemoval = (await gameRead(roomSession, gameId)).revision
    })

    test.describe("when an approval is still pending", () => {
      let before: GameReadResponse
      let after: GameReadResponse
      let responseStatus: number
      let responseBody: unknown
      let subscriber: Awaited<ReturnType<typeof lobby.createTrackedSubscriber>>

      test.beforeEach(async () => {
        before = (await gameRead(roomSession, gameId)) as GameReadResponse
        subscriber = await lobby.createTrackedSubscriber(gameId)
        const response = await playerSessions[3]!.post(
          gameApiPaths.removeVote(gameId, playerIds.Cara!)
        )
        responseStatus = response.status()
        responseBody = await response.json()
        after = (await gameRead(roomSession, gameId)) as GameReadResponse
      })

      test("reports the vote as pending", () => {
        expect(responseStatus).toBe(200)
        expect(responseBody).toMatchObject({
          approvals: 1,
          requiredApprovals: 3,
          pending: true,
          removed: false,
        })
      })

      test("preserves the game state and readiness", async () => {
        expect(after).toEqual(before)
        for (const playerId of Object.values(playerIds)) {
          expect((await persistence.player(gameId, playerId)).readiness).toBe(
            "ready"
          )
        }
        expect(await subscriber.hasMessageAfterPing()).toBe(false)
      })
    })

    test.describe("when a final approval removes one player", () => {
      let isolatedGameId: string
      let isolatedPlayerIds: Record<string, string>
      let isolatedState: StateInspector
      let finalApprovalBody: unknown
      let state: GameReadResponse

      test.beforeEach(async ({ playwright }) => {
        const fixture = await gameSessionCreate(
          playwright,
          LOBBY_TEST_GAMES.threePlayers
        )
        isolatedGameId = fixture.gameId
        const isolatedRoomSession = lobby.track(fixture.session)
        const isolatedPlayerSessions = await lobby.createPlayerSessions(
          playwright,
          isolatedRoomSession,
          3
        )
        const firstTeamId = (
          await teamCreate(isolatedRoomSession, isolatedGameId)
        ).teamId
        const names = ["Alice", "Bob", "Cara"]
        isolatedPlayerIds = await lobby.claimNamedPlayers(
          isolatedPlayerSessions,
          isolatedGameId,
          names
        )
        for (const index of [0, 1]) {
          expect(
            (
              await isolatedPlayerSessions[index]!.post(
                gameApiPaths.teamPlayers(isolatedGameId, firstTeamId)
              )
            ).status()
          ).toBe(200)
          expect(
            (
              await isolatedPlayerSessions[index]!.post(
                gameApiPaths.ready(isolatedGameId)
              )
            ).status()
          ).toBe(200)
        }
        isolatedState = lobby.createStateInspector()
        await isolatedState.setPlayerReadiness(
          isolatedGameId,
          isolatedPlayerIds.Cara!,
          "ready"
        )
        const path = gameApiPaths.removeVote(
          isolatedGameId,
          isolatedPlayerIds.Alice!
        )
        expect((await isolatedPlayerSessions[1]!.post(path)).status()).toBe(200)
        const finalApproval = await isolatedPlayerSessions[2]!.post(path)
        expect(finalApproval.status()).toBe(200)
        finalApprovalBody = await finalApproval.json()
        state = (await gameRead(
          isolatedRoomSession,
          isolatedGameId
        )) as GameReadResponse
      })

      test("reports the completed removal", () => {
        expect(finalApprovalBody).toMatchObject({
          targetPlayerId: isolatedPlayerIds.Alice,
          pending: false,
          removed: true,
        })
      })

      test("keeps only the remaining assigned player and resets readiness", async () => {
        expect(
          state.teams
            .flatMap((team: TeamState) => team.players)
            .map(({ playerId }) => playerId)
        ).not.toContain(isolatedPlayerIds.Alice)
        expect(state.unassignedPlayers).toEqual([
          expect.objectContaining({
            playerId: isolatedPlayerIds.Cara,
            ready: false,
          }),
        ])
        expect(state.teams).toEqual([
          expect.objectContaining({
            players: [
              expect.objectContaining({
                playerId: isolatedPlayerIds.Bob,
                ready: false,
              }),
            ],
          }),
        ])
        expect(
          (await isolatedState.player(isolatedGameId, isolatedPlayerIds.Cara!))
            .readiness
        ).toBe("not-ready")
      })
    })

    test.describe("when approval reevaluation removes multiple players", () => {
      let responseStatus: number
      let responseBody: unknown
      let state: GameReadResponse
      let subscriber: Awaited<ReturnType<typeof lobby.createTrackedSubscriber>>

      test.beforeEach(async () => {
        subscriber = await lobby.createTrackedSubscriber(gameId)
        const response = await playerSessions[3]!.post(
          gameApiPaths.removeVote(gameId, playerIds.Alice!)
        )
        responseStatus = response.status()
        responseBody = await response.json()
        state = (await gameRead(roomSession, gameId)) as GameReadResponse
      })

      test("reports the completed removal", () => {
        expect(responseStatus).toBe(200)
        expect(responseBody).toMatchObject({
          targetPlayerId: playerIds.Alice,
          approvals: 0,
          requiredApprovals: 0,
          pending: false,
          removed: true,
        })
      })

      test("increments the revision and keeps the remaining team members", () => {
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
      })

      test("removes both players from Redis", async () => {
        for (const playerName of ["Alice", "Bob"]) {
          const playerId = playerIds[playerName]!
          expect(await persistence.player(gameId, playerId)).toMatchObject({
            exists: false,
            registered: false,
          })
        }
      })

      test("resets readiness for both remaining players", async () => {
        expect(
          (await persistence.player(gameId, playerIds.Cara!)).readiness
        ).toBe("not-ready")
        expect(
          (await persistence.player(gameId, playerIds.Dan!)).readiness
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

    test.describe("when a remaining player's readiness is malformed", () => {
      let invalidPlayerBefore: PlayerPersistenceState
      let revisionBefore: number
      let approvalsBefore: string[]
      let responseStatus: number
      let responseBody: unknown
      let subscriber: Awaited<ReturnType<typeof lobby.createTrackedSubscriber>>

      test.beforeEach(async () => {
        await persistence.setPlayerReadiness(gameId, playerIds.Dan!, "invalid")
        invalidPlayerBefore = await persistence.player(gameId, playerIds.Dan!)
        revisionBefore = (await gameRead(roomSession, gameId)).revision
        approvalsBefore = (
          await persistence.removalVote(gameId, playerIds.Alice!)
        ).approvalIds
        subscriber = await lobby.createTrackedSubscriber(gameId)

        const response = await playerSessions[3]!.post(
          gameApiPaths.removeVote(gameId, playerIds.Alice!)
        )
        responseStatus = response.status()
        responseBody = await response.json()
      })

      test("rejects the request with an internal error", () => {
        expect(responseStatus).toBe(500)
        expect(responseBody).toMatchObject({
          error: ApiErrorCode.INTERNAL_SERVER_ERROR,
        })
      })

      test("does not partially change player or vote state", async () => {
        expect(await persistence.player(gameId, playerIds.Dan!)).toEqual(
          invalidPlayerBefore
        )
        expect((await gameRead(roomSession, gameId)).revision).toBe(
          revisionBefore
        )
        expect(
          (await persistence.removalVote(gameId, playerIds.Alice!)).approvalIds
        ).toEqual(approvalsBefore)
      })

      test("does not publish a game state change", async () => {
        expect(await subscriber.hasMessageAfterPing()).toBe(false)
      })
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
      roomSession = lobby.track(fixture.session)
      const [createdTargetSession, createdApproverSession] =
        await lobby.createPlayerSessions(playwright, roomSession, 2)
      targetSession = createdTargetSession!
      approverSession = createdApproverSession!
      targetPlayerId = (await playerClaim(targetSession!, gameId, "Alice"))
        .playerId
      await playerClaim(approverSession!, gameId, "Bob")
    })

    test.describe("when the other player approves the removal", () => {
      let responseStatus: number
      let responseBody: unknown
      let staleTargetStatus: number
      let staleTargetBody: unknown
      let nameReclaimStatus: number
      let state: Awaited<ReturnType<typeof gameRead>>

      test.beforeEach(async ({ playwright }) => {
        const response = await approverSession!.post(
          gameApiPaths.removeVote(gameId, targetPlayerId)
        )
        responseStatus = response.status()
        responseBody = await response.json()
        state = await gameRead(roomSession, gameId)

        const staleTargetRequest = await targetSession!.post(
          gameApiPaths.ready(gameId)
        )
        staleTargetStatus = staleTargetRequest.status()
        staleTargetBody = await staleTargetRequest.json()

        const replacementSession = lobby.track(
          await createPlayerApiContext(playwright, roomSession)
        )
        const reclaimedName = await replacementSession.post(
          gameApiPaths.player(gameId),
          { data: { name: "Alice" } }
        )
        nameReclaimStatus = reclaimedName.status()
      })

      test("removes the target as soon as the only approval is submitted", () => {
        expect(responseStatus).toBe(200)
        expect(responseBody).toMatchObject({
          targetPlayerId,
          approvals: 0,
          requiredApprovals: 0,
          pending: false,
          removed: true,
        })
        expect(state.unassignedPlayers).toEqual([
          expect.objectContaining({ name: "Bob" }),
        ])
      })

      test("invalidates the removed player's identity and releases their name", () => {
        expect(staleTargetStatus).toBe(401)
        expect(staleTargetBody).toMatchObject({
          error: ApiErrorCode.UNAUTHORIZED,
        })
        expect(nameReclaimStatus).toBe(201)
      })
    })

    test("returns player not found for status after target removal", async () => {
      const path = gameApiPaths.removeVote(gameId, targetPlayerId)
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
})
