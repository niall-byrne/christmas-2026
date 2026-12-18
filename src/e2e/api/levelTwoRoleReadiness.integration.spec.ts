import { ApiErrorCode } from "@/contracts/game/api/data"
import { gameApiPaths } from "@/e2e/resources/gameApiPaths"
import { gameRead } from "@/e2e/resources/games"
import {
  assignLevelTwoRoles,
  createLevelTwoScenario,
  type LevelTwoScenario,
} from "@/e2e/resources/levelTwoTestHelpers"
import { expect, test } from "@/e2e/resources/test"
import {
  subscribeToGameStateEvents,
  waitForGameStateSubscribers,
} from "@/e2e/resources/redis"
import { redisKeys } from "@/game/api/redis/redisKeys"

test.describe("Level Two role and readiness routes", () => {
  let scenario: LevelTwoScenario

  test.beforeEach(async ({ playwright }) => {
    scenario = await createLevelTwoScenario(playwright)
  })

  test.afterEach(async () => {
    await scenario.dispose()
  })

  test.describe("when Level One advances into Level Two", () => {
    let state: Awaited<ReturnType<typeof gameRead>>

    test.beforeEach(async () => {
      state = await gameRead(scenario.roomSession, scenario.gameId)
    })

    test("initializes the Level Two instructions snapshot", () => {
      expect(state.game.currentLevel).toBe(2)
      expect(state.levels[1]!.roundStatus).toBe("level_complete")
      expect(state.levels[2]!.roundStatus).toBe("level_instructions")
    })
  })

  test.describe("when the roster key used by role selection has the wrong type", () => {
    let responseStatus: number
    let responseBody: unknown
    let revisionBefore: string | null
    let revisionAfter: string | null

    test.beforeEach(async () => {
      const rosterKey = redisKeys.teamPlayers(scenario.gameId, scenario.teamId)
      await scenario.redis.del(rosterKey)
      await scenario.redis.set(rosterKey, "malformed")
      revisionBefore = await scenario.redis.hget(
        redisKeys.game(scenario.gameId),
        "revision"
      )
      const response = await scenario.aliceSession.post(
        gameApiPaths.levelTwoRole(scenario.gameId),
        { data: { role: "planter" } }
      )
      responseStatus = response.status()
      responseBody = await response.json()
      revisionAfter = await scenario.redis.hget(
        redisKeys.game(scenario.gameId),
        "revision"
      )
    })

    test("returns INVALID_GAME_STATE without mutating revision", () => {
      expect(responseStatus).toBe(409)
      expect(responseBody).toMatchObject({
        error: ApiErrorCode.INVALID_GAME_STATE,
      })
      expect(revisionAfter).toBe(revisionBefore)
    })
  })

  test.describe("when the roster key used by readiness has the wrong type", () => {
    let responseStatus: number
    let responseBody: unknown
    let revisionBefore: string | null
    let revisionAfter: string | null

    test.beforeEach(async () => {
      await assignLevelTwoRoles(scenario)
      const rosterKey = redisKeys.teamPlayers(scenario.gameId, scenario.teamId)
      await scenario.redis.del(rosterKey)
      await scenario.redis.set(rosterKey, "malformed")
      revisionBefore = await scenario.redis.hget(
        redisKeys.game(scenario.gameId),
        "revision"
      )
      const response = await scenario.aliceSession.post(
        gameApiPaths.levelTwoReady(scenario.gameId)
      )
      responseStatus = response.status()
      responseBody = await response.json()
      revisionAfter = await scenario.redis.hget(
        redisKeys.game(scenario.gameId),
        "revision"
      )
    })

    test("returns INVALID_GAME_STATE without mutating revision", () => {
      expect(responseStatus).toBe(409)
      expect(responseBody).toMatchObject({
        error: ApiErrorCode.INVALID_GAME_STATE,
      })
      expect(revisionAfter).toBe(revisionBefore)
    })
  })

  test.describe("when the caller is not assigned to the selected team", () => {
    let responseStatus: number
    let responseBody: unknown
    let revisionBefore: string | null
    let revisionAfter: string | null

    test.beforeEach(async () => {
      await scenario.redis.srem(
        redisKeys.teamPlayers(scenario.gameId, scenario.teamId),
        scenario.alicePlayerId
      )
      revisionBefore = await scenario.redis.hget(
        redisKeys.game(scenario.gameId),
        "revision"
      )
      const response = await scenario.aliceSession.post(
        gameApiPaths.levelTwoRole(scenario.gameId),
        { data: { role: "planter" } }
      )
      responseStatus = response.status()
      responseBody = await response.json()
      revisionAfter = await scenario.redis.hget(
        redisKeys.game(scenario.gameId),
        "revision"
      )
    })

    test("returns 403 without mutating revision", () => {
      expect(responseStatus).toBe(403)
      expect(responseBody).toMatchObject({
        error: ApiErrorCode.PLAYER_NOT_ASSIGNED,
      })
      expect(revisionAfter).toBe(revisionBefore)
    })
  })

  test.describe("when a player claims an occupied role", () => {
    let initialClaimStatus: number
    let occupiedClaimStatus: number
    let occupiedClaimBody: unknown

    test.beforeEach(async () => {
      initialClaimStatus = (
        await scenario.aliceSession.post(
          gameApiPaths.levelTwoRole(scenario.gameId),
          { data: { role: "planter" } }
        )
      ).status()
      const occupiedClaim = await scenario.bobSession.post(
        gameApiPaths.levelTwoRole(scenario.gameId),
        { data: { role: "planter" } }
      )
      occupiedClaimStatus = occupiedClaim.status()
      occupiedClaimBody = await occupiedClaim.json()
    })

    test("returns SLOT_OCCUPIED for the second claim", () => {
      expect(initialClaimStatus).toBe(200)
      expect(occupiedClaimStatus).toBe(409)
      expect(occupiedClaimBody).toMatchObject({
        error: ApiErrorCode.SLOT_OCCUPIED,
      })
    })
  })

  test.describe("when role POST arrives after the countdown deadline", () => {
    let responseStatus: number
    let responseBody: unknown
    let publishedEvent: unknown
    let beforeRoles: {
      planterPlayerId: string | null
      decoratorPlayerId: string | null
    }
    let afterRoles: {
      planterPlayerId: string | null
      decoratorPlayerId: string | null
    }
    let revisionBefore: string | null
    let revisionAfter: string | null

    test.beforeEach(async () => {
      await assignLevelTwoRoles(scenario)
      await scenario.aliceSession.post(
        gameApiPaths.levelTwoReady(scenario.gameId)
      )
      await scenario.bobSession.post(
        gameApiPaths.levelTwoReady(scenario.gameId)
      )
      let state = await gameRead(scenario.roomSession, scenario.gameId)
      const beforeTeam = state.levels[2]!.teamsById[scenario.teamId]
      beforeRoles = {
        planterPlayerId: beforeTeam.planterPlayerId,
        decoratorPlayerId: beforeTeam.decoratorPlayerId,
      }
      const countdownEndsAt = Date.now()
      await scenario.redis.hset(
        redisKeys.levelTwo(scenario.gameId),
        "roundStartedAt",
        new Date(countdownEndsAt - 15_000).toISOString(),
        "roundEndsAt",
        new Date(countdownEndsAt).toISOString()
      )
      revisionBefore = await scenario.redis.hget(
        redisKeys.game(scenario.gameId),
        "revision"
      )
      const subscriber = await subscribeToGameStateEvents(scenario.gameId)
      await waitForGameStateSubscribers(scenario.gameId)
      const response = await scenario.aliceSession.post(
        gameApiPaths.levelTwoRole(scenario.gameId),
        { data: { role: "planter" } }
      )
      responseStatus = response.status()
      responseBody = await response.json()
      publishedEvent = await subscriber.nextMessage()
      await subscriber.close()
      revisionAfter = await scenario.redis.hget(
        redisKeys.game(scenario.gameId),
        "revision"
      )
      state = await gameRead(scenario.roomSession, scenario.gameId)
      const afterTeam = state.levels[2]!.teamsById[scenario.teamId]
      afterRoles = {
        planterPlayerId: afterTeam.planterPlayerId,
        decoratorPlayerId: afterTeam.decoratorPlayerId,
      }
    })

    test("publishes one promotion and rejects the role action", () => {
      expect(responseStatus).toBe(410)
      expect(responseBody).toMatchObject({ error: ApiErrorCode.ROUND_INACTIVE })
      expect(Number(revisionAfter)).toBe(Number(revisionBefore) + 1)
      expect(afterRoles).toEqual(beforeRoles)
      expect(publishedEvent).toMatchObject({
        type: "game.state.changed",
        data: {
          game: { revision: Number(revisionAfter) },
          levels: { 2: { roundStatus: "level_in_progress" } },
        },
      })
    })
  })

  test.describe("when an unassigned role request arrives after the countdown deadline", () => {
    let responseStatus: number
    let responseBody: unknown
    let roundBefore: Record<string, string>
    let roundAfter: Record<string, string>
    let revisionBefore: string | null
    let revisionAfter: string | null
    let published: boolean

    test.beforeEach(async () => {
      await assignLevelTwoRoles(scenario)
      await scenario.aliceSession.post(
        gameApiPaths.levelTwoReady(scenario.gameId)
      )
      await scenario.bobSession.post(
        gameApiPaths.levelTwoReady(scenario.gameId)
      )
      const countdownEndsAt = Date.now()
      await scenario.redis.hset(
        redisKeys.levelTwo(scenario.gameId),
        "roundStartedAt",
        new Date(countdownEndsAt - 15_000).toISOString(),
        "roundEndsAt",
        new Date(countdownEndsAt).toISOString()
      )
      await scenario.redis.srem(
        redisKeys.teamPlayers(scenario.gameId, scenario.teamId),
        scenario.alicePlayerId
      )
      roundBefore = await scenario.redis.hgetall(
        redisKeys.levelTwo(scenario.gameId)
      )
      revisionBefore = await scenario.redis.hget(
        redisKeys.game(scenario.gameId),
        "revision"
      )
      const subscriber = await subscribeToGameStateEvents(scenario.gameId)
      await waitForGameStateSubscribers(scenario.gameId)
      const response = await scenario.aliceSession.post(
        gameApiPaths.levelTwoRole(scenario.gameId),
        { data: { role: "planter" } }
      )
      responseStatus = response.status()
      responseBody = await response.json()
      published = await subscriber.hasMessageAfterPing()
      await subscriber.close()
      roundAfter = await scenario.redis.hgetall(
        redisKeys.levelTwo(scenario.gameId)
      )
      revisionAfter = await scenario.redis.hget(
        redisKeys.game(scenario.gameId),
        "revision"
      )
    })

    test("rejects without promoting, revising, or publishing", () => {
      expect(responseStatus).toBe(403)
      expect(responseBody).toMatchObject({
        error: ApiErrorCode.PLAYER_NOT_ASSIGNED,
      })
      expect(roundAfter).toEqual(roundBefore)
      expect(revisionAfter).toBe(revisionBefore)
      expect(published).toBe(false)
    })
  })

  test.describe("when a player switches roles and deselects", () => {
    let planterStatus: number
    let decoratorStatus: number
    let deselectStatus: number
    let state: Awaited<ReturnType<typeof gameRead>>

    test.beforeEach(async () => {
      planterStatus = (
        await scenario.aliceSession.post(
          gameApiPaths.levelTwoRole(scenario.gameId),
          { data: { role: "planter" } }
        )
      ).status()
      decoratorStatus = (
        await scenario.aliceSession.post(
          gameApiPaths.levelTwoRole(scenario.gameId),
          { data: { role: "decorator" } }
        )
      ).status()
      deselectStatus = (
        await scenario.aliceSession.delete(
          gameApiPaths.levelTwoRole(scenario.gameId)
        )
      ).status()
      state = await gameRead(scenario.roomSession, scenario.gameId)
    })

    test("clears both role assignments for the team", () => {
      const team = state.levels[2]!.teamsById[scenario.teamId]
      expect(planterStatus).toBe(200)
      expect(decoratorStatus).toBe(200)
      expect(deselectStatus).toBe(200)
      expect(team.planterPlayerId).toBeNull()
      expect(team.decoratorPlayerId).toBeNull()
    })
  })

  test.describe("when readiness is requested before both roles are assigned", () => {
    let status: number

    test.beforeEach(async () => {
      status = (
        await scenario.aliceSession.post(
          gameApiPaths.levelTwoReady(scenario.gameId)
        )
      ).status()
    })

    test("rejects the request", () => {
      expect(status).toBe(409)
    })
  })

  test.describe("when one player confirms and then cancels readiness", () => {
    let roleStatuses: { planter: number; decorator: number }
    let readyStatus: number
    let cancelStatus: number
    let stateAfterReady: Awaited<ReturnType<typeof gameRead>>
    let stateAfterCancel: Awaited<ReturnType<typeof gameRead>>

    test.beforeEach(async () => {
      const { planterResponse, decoratorResponse } =
        await assignLevelTwoRoles(scenario)
      roleStatuses = {
        planter: planterResponse.status(),
        decorator: decoratorResponse.status(),
      }

      readyStatus = (
        await scenario.aliceSession.post(
          gameApiPaths.levelTwoReady(scenario.gameId)
        )
      ).status()
      stateAfterReady = await gameRead(scenario.roomSession, scenario.gameId)

      cancelStatus = (
        await scenario.aliceSession.delete(
          gameApiPaths.levelTwoReady(scenario.gameId)
        )
      ).status()
      stateAfterCancel = await gameRead(scenario.roomSession, scenario.gameId)
    })

    test("tracks readiness changes without starting the round", () => {
      expect(roleStatuses.planter).toBe(200)
      expect(roleStatuses.decorator).toBe(200)
      expect(readyStatus).toBe(200)
      expect(cancelStatus).toBe(200)
      expect(stateAfterReady.levels[2]!.roundStatus).toBe("level_instructions")
      expect(
        stateAfterReady.levels[2]!.readinessByPlayerId[scenario.alicePlayerId]
      ).toBe(true)
      expect(
        stateAfterCancel.levels[2]!.readinessByPlayerId[scenario.alicePlayerId]
      ).toBe(false)
    })
  })

  test.describe("when readiness is cancelled during the countdown", () => {
    let status: number
    let state: Awaited<ReturnType<typeof gameRead>>

    test.beforeEach(async () => {
      await assignLevelTwoRoles(scenario)
      await scenario.aliceSession.post(
        gameApiPaths.levelTwoReady(scenario.gameId)
      )
      await scenario.bobSession.post(
        gameApiPaths.levelTwoReady(scenario.gameId)
      )
      status = (
        await scenario.aliceSession.delete(
          gameApiPaths.levelTwoReady(scenario.gameId)
        )
      ).status()
      state = await gameRead(scenario.roomSession, scenario.gameId)
    })

    test("returns everyone to instructions and clears readiness", () => {
      expect(status).toBe(200)
      expect(state.levels[2]!.roundStatus).toBe("level_instructions")
      expect(state.levels[2]!.roundStartedAt).toBeNull()
      expect(state.levels[2]!.roundEndsAt).toBeNull()
      expect(Object.values(state.levels[2]!.readinessByPlayerId)).toEqual([
        false,
        false,
      ])
    })
  })

  test.describe("while countdown is valid", () => {
    let firstStatus: number
    let repeatedStatus: number
    let revisionBefore: string | null
    let revisionAfter: string | null

    test.beforeEach(async () => {
      await assignLevelTwoRoles(scenario)
      firstStatus = (
        await scenario.aliceSession.post(
          gameApiPaths.levelTwoReady(scenario.gameId)
        )
      ).status()
      await scenario.bobSession.post(
        gameApiPaths.levelTwoReady(scenario.gameId)
      )
      revisionBefore = await scenario.redis.hget(
        redisKeys.game(scenario.gameId),
        "revision"
      )
      repeatedStatus = (
        await scenario.aliceSession.post(
          gameApiPaths.levelTwoReady(scenario.gameId)
        )
      ).status()
      revisionAfter = await scenario.redis.hget(
        redisKeys.game(scenario.gameId),
        "revision"
      )
    })

    test("returns a no-op for repeated POST without changing revision", () => {
      expect(firstStatus).toBe(200)
      expect(repeatedStatus).toBe(200)
      expect(revisionAfter).toBe(revisionBefore)
    })
  })

  test.describe("when DELETE is the first request after the countdown deadline", () => {
    let deleteStatus: number
    let state: Awaited<ReturnType<typeof gameRead>>
    let revisionBefore: string | null
    let revisionAfter: string | null
    let responseBody: { error?: string }

    test.beforeEach(async () => {
      await assignLevelTwoRoles(scenario)
      await scenario.aliceSession.post(
        gameApiPaths.levelTwoReady(scenario.gameId)
      )
      await scenario.bobSession.post(
        gameApiPaths.levelTwoReady(scenario.gameId)
      )
      const countdownEndsAt = Date.now()
      await scenario.redis.hset(
        redisKeys.levelTwo(scenario.gameId),
        "roundStartedAt",
        new Date(countdownEndsAt - 15_000).toISOString(),
        "roundEndsAt",
        new Date(countdownEndsAt).toISOString()
      )
      revisionBefore = await scenario.redis.hget(
        redisKeys.game(scenario.gameId),
        "revision"
      )
      const deleteResponse = await scenario.aliceSession.delete(
        gameApiPaths.levelTwoReady(scenario.gameId)
      )
      deleteStatus = deleteResponse.status()
      responseBody = await deleteResponse.json()
      revisionAfter = await scenario.redis.hget(
        redisKeys.game(scenario.gameId),
        "revision"
      )
      expect(
        await scenario.redis.hget(
          redisKeys.levelTwo(scenario.gameId),
          "roundStatus"
        )
      ).toBe("level_in_progress")
      state = await gameRead(scenario.roomSession, scenario.gameId)
    })

    test("promotes and increments during DELETE before returning inactive", () => {
      expect(deleteStatus).toBe(410)
      expect(Number(revisionAfter)).toBe(Number(revisionBefore) + 1)
      expect(state.levels[2]!.roundStatus).toBe("level_in_progress")
      expect(responseBody).toMatchObject({ error: ApiErrorCode.ROUND_INACTIVE })
      expect(Object.values(state.levels[2]!.readinessByPlayerId)).toEqual([
        false,
        false,
      ])
    })
  })

  test.describe("after the countdown deadline", () => {
    let postStatus: number
    let postBody: Record<string, unknown>
    let deleteStatus: number
    let revisionBefore: string | null
    let revisionAfterPost: string | null
    let revisionAfterDelete: string | null
    let stateAfterPost: Awaited<ReturnType<typeof gameRead>>

    test.beforeEach(async () => {
      await assignLevelTwoRoles(scenario)
      await scenario.aliceSession.post(
        gameApiPaths.levelTwoReady(scenario.gameId)
      )
      await scenario.bobSession.post(
        gameApiPaths.levelTwoReady(scenario.gameId)
      )
      const countdownEndsAt = Date.now()
      await scenario.redis.hset(
        redisKeys.levelTwo(scenario.gameId),
        "roundStartedAt",
        new Date(countdownEndsAt - 15_000).toISOString(),
        "roundEndsAt",
        new Date(countdownEndsAt).toISOString()
      )
      revisionBefore = await scenario.redis.hget(
        redisKeys.game(scenario.gameId),
        "revision"
      )
      const postResponse = await scenario.aliceSession.post(
        gameApiPaths.levelTwoReady(scenario.gameId)
      )
      postStatus = postResponse.status()
      postBody = await postResponse.json()
      revisionAfterPost = await scenario.redis.hget(
        redisKeys.game(scenario.gameId),
        "revision"
      )
      stateAfterPost = await gameRead(scenario.roomSession, scenario.gameId)
      deleteStatus = (
        await scenario.aliceSession.delete(
          gameApiPaths.levelTwoReady(scenario.gameId)
        )
      ).status()
      revisionAfterDelete = await scenario.redis.hget(
        redisKeys.game(scenario.gameId),
        "revision"
      )
    })

    test("promotes countdown once for POST and rejects subsequent DELETE", () => {
      expect(postStatus).toBe(200)
      expect(deleteStatus).toBe(410)
      expect(Number(revisionAfterPost)).toBe(Number(revisionBefore) + 1)
      expect(revisionAfterDelete).toBe(revisionAfterPost)
      expect(stateAfterPost.levels[2]!.roundStatus).toBe("level_in_progress")
      const levelTwo = stateAfterPost.levels[2]!
      const responseTeam = (
        postBody.teamsById as Record<
          string,
          {
            lastDropAt: string | null
            tree: { plantReadyAt: string | null; lastUpdatedAt: string | null }
            dog: { spawnedAt: string | null; lastUpdatedAt: string | null }
          }
        >
      )[scenario.teamId]
      expect(responseTeam.lastDropAt).toBeNull()
      expect(responseTeam.tree.plantReadyAt).toBeNull()
      expect(responseTeam.dog.spawnedAt).toBeNull()
      expect(responseTeam.tree.lastUpdatedAt).toBe(levelTwo.roundStartedAt)
      expect(responseTeam.dog.lastUpdatedAt).toBe(levelTwo.roundStartedAt)
      expect(postBody.ready).toBe(false)
      expect(
        (postBody.readinessByPlayerId as Record<string, boolean>)[
          scenario.alicePlayerId
        ]
      ).toBe(false)
      expect(Object.values(levelTwo.readinessByPlayerId)).toEqual([
        false,
        false,
      ])
    })
  })

  test.describe("when every player confirms readiness", () => {
    let roleStatuses: { planter: number; decorator: number }
    let readyStatuses: { alice: number; bob: number }
    let state: Awaited<ReturnType<typeof gameRead>>

    test.beforeEach(async () => {
      const { planterResponse, decoratorResponse } =
        await assignLevelTwoRoles(scenario)
      roleStatuses = {
        planter: planterResponse.status(),
        decorator: decoratorResponse.status(),
      }

      readyStatuses = {
        alice: (
          await scenario.aliceSession.post(
            gameApiPaths.levelTwoReady(scenario.gameId)
          )
        ).status(),
        bob: (
          await scenario.bobSession.post(
            gameApiPaths.levelTwoReady(scenario.gameId)
          )
        ).status(),
      }

      state = await gameRead(scenario.roomSession, scenario.gameId)
    })

    test("starts a 15-second countdown before the 120-second round", () => {
      expect(roleStatuses.planter).toBe(200)
      expect(roleStatuses.decorator).toBe(200)
      expect(readyStatuses.alice).toBe(200)
      expect(readyStatuses.bob).toBe(200)
      expect(state.levels[2]!.roundStatus).toBe("level_countdown")
      expect(new Date(state.levels[2]!.roundEndsAt!).getTime()).toBe(
        new Date(state.levels[2]!.roundStartedAt!).getTime() + 15_000
      )
    })
  })
})
