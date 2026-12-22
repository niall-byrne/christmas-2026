import { ApiErrorCode } from "@/contracts/game/api/data"
import { gameApiPaths } from "@/e2e/resources/gameApiPaths"
import { gameRead } from "@/e2e/resources/games"
import {
  assignLevelTwoRoles,
  createLevelTwoScenario,
  startLevelTwoRound,
  type LevelTwoScenario,
} from "@/e2e/resources/levelTwoTestHelpers"
import { expect, test } from "@/e2e/resources/test"
import {
  subscribeToGameStateEvents,
  waitForGameStateSubscribers,
} from "@/e2e/resources/redis"
import { redisKeys } from "@/game/api/redis/redisKeys"

test.describe("Level Two lifecycle and malformed state routes", () => {
  const TEST_FIXTURES = {
    invalidTreeLocks: [
      {
        label: "planting mode has no plant deadline",
        treeMode: "planting",
        plantReadyAt: "",
        tackledUntil: "",
      },
      {
        label: "tackled mode has no tackle deadline",
        treeMode: "tackled",
        plantReadyAt: "",
        tackledUntil: "",
      },
      {
        label: "idle mode retains a plant deadline",
        treeMode: "idle",
        plantReadyAt: "2026-12-17T23:00:00.000Z",
        tackledUntil: "",
      },
      {
        label: "idle mode retains a tackle deadline",
        treeMode: "idle",
        plantReadyAt: "",
        tackledUntil: "2026-12-17T23:00:00.000Z",
      },
    ],
  } as const
  let scenario: LevelTwoScenario

  test.beforeEach(async ({ playwright }) => {
    scenario = await createLevelTwoScenario(playwright)
  })

  test.afterEach(async () => {
    await scenario.dispose()
  })

  test.describe("when team JSON is malformed", () => {
    let roleStatuses: { planter: number; decorator: number }
    let responseStatus: number
    let responseBody: unknown
    let revisionBefore: string | null
    let revisionAfter: string | null

    test.beforeEach(async () => {
      const { planterResponse, decoratorResponse } =
        await assignLevelTwoRoles(scenario)
      roleStatuses = {
        planter: planterResponse.status(),
        decorator: decoratorResponse.status(),
      }

      await scenario.redis.hset(
        redisKeys.levelTwoTeam(scenario.gameId, scenario.teamId),
        "hungOrnaments",
        '[{"bad":true}]'
      )

      revisionBefore = await scenario.redis.hget(
        redisKeys.game(scenario.gameId),
        "revision"
      )
      const response = await scenario.bobSession.post(
        gameApiPaths.levelTwoReady(scenario.gameId)
      )
      responseStatus = response.status()
      responseBody = await response.json()
      revisionAfter = await scenario.redis.hget(
        redisKeys.game(scenario.gameId),
        "revision"
      )
    })

    test("rejects readiness mutation and preserves revision", () => {
      expect(roleStatuses.planter).toBe(200)
      expect(roleStatuses.decorator).toBe(200)
      expect(responseStatus).toBe(409)
      expect(responseBody).toMatchObject({
        error: ApiErrorCode.INVALID_GAME_STATE,
      })
      expect(revisionAfter).toBe(revisionBefore)
    })
  })

  for (const invalidLock of TEST_FIXTURES.invalidTreeLocks) {
    test.describe(`when ${invalidLock.label}`, () => {
      let responseStatus: number
      let responseBody: unknown
      let revisionBefore: string | null
      let revisionAfter: string | null

      test.beforeEach(async () => {
        await assignLevelTwoRoles(scenario)
        await scenario.redis.hset(
          redisKeys.levelTwoTeam(scenario.gameId, scenario.teamId),
          "treeMode",
          invalidLock.treeMode,
          "treePlantReadyAt",
          invalidLock.plantReadyAt,
          "treeTackledUntil",
          invalidLock.tackledUntil
        )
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

      test("rejects readiness without mutating revision", () => {
        expect(responseStatus).toBe(409)
        expect(responseBody).toMatchObject({
          error: ApiErrorCode.INVALID_GAME_STATE,
        })
        expect(revisionAfter).toBe(revisionBefore)
      })
    })
  }

  test.describe("when the first request is after both countdown and round deadlines", () => {
    let responseStatus: number
    let responseBody: unknown
    let revisionBefore: string | null
    let revisionAfter: string | null
    let state: Awaited<ReturnType<typeof gameRead>>

    test.beforeEach(async () => {
      await assignLevelTwoRoles(scenario)
      await scenario.aliceSession.post(
        gameApiPaths.levelTwoReady(scenario.gameId)
      )
      await scenario.bobSession.post(
        gameApiPaths.levelTwoReady(scenario.gameId)
      )

      const activeRoundEndsAt = Date.now()
      await scenario.redis.hset(
        redisKeys.levelTwo(scenario.gameId),
        "roundStartedAt",
        new Date(activeRoundEndsAt - 135_000).toISOString(),
        "roundEndsAt",
        new Date(activeRoundEndsAt - 120_000).toISOString()
      )
      revisionBefore = await scenario.redis.hget(
        redisKeys.game(scenario.gameId),
        "revision"
      )
      const response = await scenario.bobSession.post(
        gameApiPaths.levelTwoDecorator(scenario.gameId),
        { data: { action: "drop", kind: "standard", targetX: 50 } }
      )
      responseStatus = response.status()
      responseBody = await response.json()
      revisionAfter = await scenario.redis.hget(
        redisKeys.game(scenario.gameId),
        "revision"
      )
      state = await gameRead(scenario.roomSession, scenario.gameId)
    })

    test("finalizes the round once and rejects the late action", () => {
      const team = state.levels[2]!.teamsById[scenario.teamId]
      expect(responseStatus).toBe(410)
      expect(responseBody).toMatchObject({ error: ApiErrorCode.ROUND_EXPIRED })
      expect(Number(revisionAfter)).toBe(Number(revisionBefore) + 1)
      expect(state.levels[2]!.roundStatus).toBe("level_complete")
      expect(team.activeDrops).toHaveLength(0)
    })
  })

  test.describe("when a snapshot reads a countdown whose full round elapsed", () => {
    let state: Awaited<ReturnType<typeof gameRead>>
    let event: unknown
    let revision: string | null

    test.beforeEach(async () => {
      await assignLevelTwoRoles(scenario)
      await scenario.aliceSession.post(
        gameApiPaths.levelTwoReady(scenario.gameId)
      )
      await scenario.bobSession.post(
        gameApiPaths.levelTwoReady(scenario.gameId)
      )
      const roundEndsAt = Date.now()
      await scenario.redis.hset(
        redisKeys.levelTwo(scenario.gameId),
        "roundStartedAt",
        new Date(roundEndsAt - 135_000).toISOString(),
        "roundEndsAt",
        new Date(roundEndsAt - 120_000).toISOString()
      )
      const subscriber = await subscribeToGameStateEvents(scenario.gameId)
      await waitForGameStateSubscribers(scenario.gameId)
      state = await gameRead(scenario.roomSession, scenario.gameId)
      event = await subscriber.nextMessage()
      revision = await scenario.redis.hget(
        redisKeys.game(scenario.gameId),
        "revision"
      )
      await subscriber.close()
    })

    test("returns and publishes the committed completion revision", () => {
      expect(state.levels[2]!.roundStatus).toBe("level_complete")
      expect(state.game.revision).toBe(Number(revision))
      expect(event).toMatchObject({
        type: "game.state.changed",
        data: { levels: { 2: { roundStatus: "level_complete" } } },
      })
    })
  })

  test.describe("when readiness persisted state is malformed", () => {
    let responseStatus: number
    let responseBody: unknown
    let revisionBefore: string | null
    let revisionAfter: string | null

    test.beforeEach(async () => {
      await scenario.redis.hset(
        redisKeys.levelTwo(scenario.gameId),
        `readiness:${scenario.alicePlayerId}`,
        "invalid"
      )
      revisionBefore = await scenario.redis.hget(
        redisKeys.game(scenario.gameId),
        "revision"
      )
      const response = await scenario.roomSession.get(
        `/api/v1/games/${scenario.gameId}`
      )
      responseStatus = response.status()
      responseBody = await response.json()
      revisionAfter = await scenario.redis.hget(
        redisKeys.game(scenario.gameId),
        "revision"
      )
    })

    test("rejects the snapshot without mutating revision", () => {
      expect(responseStatus).toBe(500)
      expect(responseBody).toEqual({
        message: "Internal server error",
        error: ApiErrorCode.INTERNAL_SERVER_ERROR,
      })
      expect(revisionAfter).toBe(revisionBefore)
    })
  })

  test.describe("when readiness contains a malformed registered value", () => {
    let responseStatus: number
    let responseBody: unknown
    let revisionBefore: string | null
    let revisionAfter: string | null
    let persistedReadiness: string | null

    test.beforeEach(async () => {
      await assignLevelTwoRoles(scenario)
      await scenario.redis.hset(
        redisKeys.levelTwo(scenario.gameId),
        `readiness:${scenario.bobPlayerId}`,
        "invalid"
      )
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
      persistedReadiness = await scenario.redis.hget(
        redisKeys.levelTwo(scenario.gameId),
        `readiness:${scenario.bobPlayerId}`
      )
    })

    test("rejects before changing readiness or revision", () => {
      expect(responseStatus).toBe(409)
      expect(responseBody).toMatchObject({
        error: ApiErrorCode.INVALID_GAME_STATE,
      })
      expect(persistedReadiness).toBe("invalid")
      expect(revisionAfter).toBe(revisionBefore)
    })
  })

  test.describe("when the ready caller is absent from the persisted team", () => {
    let responseStatus: number
    let responseBody: unknown
    let revisionBefore: string | null
    let revisionAfter: string | null

    test.beforeEach(async () => {
      await assignLevelTwoRoles(scenario)
      await scenario.redis.srem(
        redisKeys.teamPlayers(scenario.gameId, scenario.teamId),
        scenario.alicePlayerId
      )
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

    test("rejects the inconsistent player-team state before mutation", () => {
      expect(responseStatus).toBe(409)
      expect(responseBody).toMatchObject({
        error: ApiErrorCode.INVALID_GAME_STATE,
      })
      expect(revisionAfter).toBe(revisionBefore)
    })
  })

  test.describe("when the done caller key has the wrong type", () => {
    let responseStatus: number
    let responseBody: unknown
    let revisionBefore: string | null
    let revisionAfter: string | null

    test.beforeEach(async () => {
      const playerKey = redisKeys.gamePlayer(
        scenario.gameId,
        scenario.alicePlayerId
      )
      await scenario.redis.del(playerKey)
      await scenario.redis.set(playerKey, "malformed")
      revisionBefore = await scenario.redis.hget(
        redisKeys.game(scenario.gameId),
        "revision"
      )
      const response = await scenario.aliceSession.post(
        gameApiPaths.levelTwoDone(scenario.gameId)
      )
      responseStatus = response.status()
      responseBody = await response.json()
      revisionAfter = await scenario.redis.hget(
        redisKeys.game(scenario.gameId),
        "revision"
      )
    })

    test("rejects the caller without mutating revision", () => {
      expect(responseStatus).toBe(404)
      expect(responseBody).toMatchObject({
        error: ApiErrorCode.PLAYER_NOT_FOUND,
      })
      expect(revisionAfter).toBe(revisionBefore)
    })
  })

  test.describe("when done first observes countdown completion", () => {
    let responseStatus: number
    let responseBody: unknown
    let state: Awaited<ReturnType<typeof gameRead>>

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
      const response = await scenario.aliceSession.post(
        gameApiPaths.levelTwoDone(scenario.gameId)
      )
      responseStatus = response.status()
      responseBody = await response.json()
      state = await gameRead(scenario.roomSession, scenario.gameId)
    })

    test("promotes the round and rejects completion as inactive", () => {
      expect(responseStatus).toBe(410)
      expect(responseBody).toMatchObject({ error: ApiErrorCode.ROUND_INACTIVE })
      expect(state.game.currentLevel).toBe(2)
      expect(state.levels[2]!.roundStatus).toBe("level_in_progress")
    })
  })

  test.describe("when round expiry is reached", () => {
    let setupStatuses: {
      planterRole: number
      decoratorRole: number
      aliceReady: number
      bobReady: number
    }
    let lateStatus: number
    let state: Awaited<ReturnType<typeof gameRead>>
    let doneStatus: number
    let doneBody: unknown
    let repeatedStatus: number
    let repeatedBody: unknown
    let revisionBeforeLate: string | null
    let revisionAfterLate: string | null
    let revisionBeforeDone: string | null
    let revisionAfterDone: string | null
    let revisionAfterRepeated: string | null
    let finalState: Awaited<ReturnType<typeof gameRead>>

    test.beforeEach(async () => {
      const {
        planterResponse,
        decoratorResponse,
        aliceReadyResponse,
        bobReadyResponse,
      } = await startLevelTwoRound(scenario)
      setupStatuses = {
        planterRole: planterResponse.status(),
        decoratorRole: decoratorResponse.status(),
        aliceReady: aliceReadyResponse.status(),
        bobReady: bobReadyResponse.status(),
      }

      await scenario.redis.hset(
        redisKeys.levelTwo(scenario.gameId),
        "roundStartedAt",
        "2020-01-01T00:00:00.000Z",
        "roundEndsAt",
        "2020-01-01T00:02:00.000Z"
      )

      revisionBeforeLate = await scenario.redis.hget(
        redisKeys.game(scenario.gameId),
        "revision"
      )
      lateStatus = (
        await scenario.aliceSession.post(
          gameApiPaths.levelTwoPlanter(scenario.gameId),
          {
            data: { action: "move_right" },
          }
        )
      ).status()
      state = await gameRead(scenario.roomSession, scenario.gameId)
      revisionAfterLate = await scenario.redis.hget(
        redisKeys.game(scenario.gameId),
        "revision"
      )
      revisionBeforeDone = revisionAfterLate

      const done = await scenario.aliceSession.post(
        gameApiPaths.levelTwoDone(scenario.gameId)
      )
      doneStatus = done.status()
      doneBody = await done.json()
      revisionAfterDone = await scenario.redis.hget(
        redisKeys.game(scenario.gameId),
        "revision"
      )

      const repeated = await scenario.bobSession.post(
        gameApiPaths.levelTwoDone(scenario.gameId)
      )
      repeatedStatus = repeated.status()
      repeatedBody = await repeated.json()
      revisionAfterRepeated = await scenario.redis.hget(
        redisKeys.game(scenario.gameId),
        "revision"
      )
      finalState = await gameRead(scenario.roomSession, scenario.gameId)
    })

    test("completes Level Two and advances to Level Three exactly once", () => {
      expect(setupStatuses.planterRole).toBe(200)
      expect(setupStatuses.decoratorRole).toBe(200)
      expect(setupStatuses.aliceReady).toBe(200)
      expect(setupStatuses.bobReady).toBe(200)
      expect(lateStatus).toBe(410)
      expect(state.levels[2]!.roundStatus).toBe("level_complete")
      expect(doneStatus).toBe(200)
      expect(doneBody).toEqual({ currentLevel: 2 })
      expect(repeatedStatus).toBe(200)
      expect(repeatedBody).toEqual({ currentLevel: 3 })
      expect(Number(revisionAfterLate)).toBe(Number(revisionBeforeLate) + 1)
      expect(Number(revisionAfterDone)).toBe(Number(revisionBeforeDone) + 1)
      expect(Number(revisionAfterRepeated)).toBe(Number(revisionAfterDone) + 1)
      expect(finalState.levels[1]!.roundStatus).toBe("level_complete")
      expect(finalState.levels[2]!.roundStatus).toBe("level_complete")
      expect(finalState.game.currentLevel).toBe(3)
    })
  })

  test.describe("when Level Two snapshot data is deleted", () => {
    let responseStatus: number
    let responseBody: unknown
    let revisionBefore: string | null
    let revisionAfter: string | null

    test.beforeEach(async () => {
      await scenario.redis.del(redisKeys.levelTwo(scenario.gameId))
      revisionBefore = await scenario.redis.hget(
        redisKeys.game(scenario.gameId),
        "revision"
      )
      const response = await scenario.roomSession.get(
        `/api/v1/games/${scenario.gameId}`
      )
      responseStatus = response.status()
      responseBody = await response.json()
      revisionAfter = await scenario.redis.hget(
        redisKeys.game(scenario.gameId),
        "revision"
      )
    })

    test("rejects the read without mutating revision", () => {
      expect(responseStatus).toBe(500)
      expect(responseBody).toEqual({
        message: "Internal server error",
        error: ApiErrorCode.INTERNAL_SERVER_ERROR,
      })
      expect(revisionAfter).toBe(revisionBefore)
    })
  })
})
