import { ApiErrorCode } from "@/contracts/game/api/data"
import { gameApiPaths } from "@/e2e/resources/gameApiPaths"
import { gameRead } from "@/e2e/resources/games"
import {
  createLevelTwoScenario,
  startLevelTwoRound,
  type LevelTwoScenario,
} from "@/e2e/resources/levelTwoTestHelpers"
import { expect, test } from "@/e2e/resources/test"
import { redisKeys } from "@/game/api/redis/redisKeys"

test.describe("Level Two decorator route", () => {
  const TEST_FIXTURES = {
    staleDropTimestamp: "2020-01-01T00:00:00.000Z",
  } as const

  let scenario: LevelTwoScenario

  test.beforeEach(async ({ playwright }) => {
    scenario = await createLevelTwoScenario(playwright)
  })

  test.afterEach(async () => {
    await scenario.dispose()
  })

  test.describe("when roles are assigned, readiness is complete, and the tree is planted", () => {
    let setupStatuses: {
      planterRole: number
      decoratorRole: number
      aliceReady: number
      bobReady: number
    }
    let dropStatus: number
    let dropBody: {
      activeDrops: Array<{ dropId: string }>
    }
    let landStatus: number
    let landBody: unknown
    let state: Awaited<ReturnType<typeof gameRead>>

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
        redisKeys.levelTwoTeam(scenario.gameId, scenario.teamId),
        "treePositionX",
        "50",
        "treeMode",
        "planted",
        "treeStationarySince",
        new Date().toISOString()
      )

      const dropResponse = await scenario.bobSession.post(
        gameApiPaths.levelTwoDecorator(scenario.gameId),
        { data: { action: "drop", kind: "standard", targetX: 50 } }
      )
      dropStatus = dropResponse.status()
      dropBody = await dropResponse.json()

      const landResponse = await scenario.bobSession.post(
        gameApiPaths.levelTwoDecorator(scenario.gameId),
        { data: { action: "land", dropId: dropBody.activeDrops[0]!.dropId } }
      )
      landStatus = landResponse.status()
      landBody = await landResponse.json()

      state = await gameRead(scenario.roomSession, scenario.gameId)
    })

    test("awards points and records one hung ornament", () => {
      const team = state.levels[2]!.teamsById[scenario.teamId]
      expect(setupStatuses.planterRole).toBe(200)
      expect(setupStatuses.decoratorRole).toBe(200)
      expect(setupStatuses.aliceReady).toBe(200)
      expect(setupStatuses.bobReady).toBe(200)
      expect(dropStatus).toBe(200)
      expect(dropBody.activeDrops).toHaveLength(1)
      expect(landStatus).toBe(200)
      expect(landBody).toMatchObject({
        landed: true,
        award: 10,
      })
      expect(team.levelTwoPoints).toBe(10)
      expect(team.hungOrnaments).toHaveLength(1)
    })
  })

  test.describe("when the shared team score has the wrong Redis type", () => {
    let responseStatus: number
    let responseBody: unknown
    let revisionBefore: string | null
    let revisionAfter: string | null
    let activeDropsAfter: string | null
    let pointsAfter: string | null

    test.beforeEach(async () => {
      await startLevelTwoRound(scenario)
      await scenario.redis.del(redisKeys.team(scenario.gameId, scenario.teamId))
      await scenario.redis.set(
        redisKeys.team(scenario.gameId, scenario.teamId),
        "invalid"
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
      activeDropsAfter = await scenario.redis.hget(
        redisKeys.levelTwoTeam(scenario.gameId, scenario.teamId),
        "activeDrops"
      )
      pointsAfter = await scenario.redis.hget(
        redisKeys.levelTwoTeam(scenario.gameId, scenario.teamId),
        "levelTwoPoints"
      )
    })

    test("rejects the mutation without partial Level Two writes", () => {
      expect(responseStatus).toBe(409)
      expect(responseBody).toMatchObject({
        error: ApiErrorCode.INVALID_GAME_STATE,
      })
      expect(revisionAfter).toBe(revisionBefore)
      expect(activeDropsAfter).toBe("[]")
      expect(pointsAfter).toBe("0")
    })
  })

  test.describe("when expensive ornaments are exhausted", () => {
    let setupStatuses: {
      planterRole: number
      decoratorRole: number
      aliceReady: number
      bobReady: number
    }
    let landStatus: number
    let landBody: unknown
    let exhaustedStatus: number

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
        redisKeys.levelTwoTeam(scenario.gameId, scenario.teamId),
        "treePositionX",
        "50",
        "treeMode",
        "planted"
      )

      const drop = await scenario.bobSession.post(
        gameApiPaths.levelTwoDecorator(scenario.gameId),
        { data: { action: "drop", kind: "expensive", targetX: 50 } }
      )
      const dropBody = (await drop.json()) as {
        activeDrops: Array<{ dropId: string }>
      }
      const land = await scenario.bobSession.post(
        gameApiPaths.levelTwoDecorator(scenario.gameId),
        { data: { action: "land", dropId: dropBody.activeDrops[0]!.dropId } }
      )
      landStatus = land.status()
      landBody = await land.json()

      await scenario.redis.hset(
        redisKeys.levelTwoTeam(scenario.gameId, scenario.teamId),
        "remainingExpensiveOrnaments",
        "0",
        "lastDropAt",
        TEST_FIXTURES.staleDropTimestamp
      )
      exhaustedStatus = (
        await scenario.bobSession.post(
          gameApiPaths.levelTwoDecorator(scenario.gameId),
          {
            data: { action: "drop", kind: "expensive" },
          }
        )
      ).status()
    })

    test("returns 409 on an additional expensive drop", () => {
      expect(setupStatuses.planterRole).toBe(200)
      expect(setupStatuses.decoratorRole).toBe(200)
      expect(setupStatuses.aliceReady).toBe(200)
      expect(setupStatuses.bobReady).toBe(200)
      expect(landStatus).toBe(200)
      expect(landBody).toMatchObject({
        landed: true,
        award: 25,
        levelTwoPoints: 25,
      })
      expect(exhaustedStatus).toBe(409)
    })
  })

  test.describe("when a second drop is attempted during cooldown", () => {
    let setupStatuses: {
      planterRole: number
      decoratorRole: number
      aliceReady: number
      bobReady: number
    }
    let firstDropStatus: number
    let cooldownStatus: number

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

      firstDropStatus = (
        await scenario.bobSession.post(
          gameApiPaths.levelTwoDecorator(scenario.gameId),
          {
            data: { action: "drop", kind: "standard", targetX: 50 },
          }
        )
      ).status()
      cooldownStatus = (
        await scenario.bobSession.post(
          gameApiPaths.levelTwoDecorator(scenario.gameId),
          {
            data: { action: "drop", kind: "standard", targetX: 50 },
          }
        )
      ).status()
    })

    test("returns 429 before cooldown elapses", () => {
      expect(setupStatuses.planterRole).toBe(200)
      expect(setupStatuses.decoratorRole).toBe(200)
      expect(setupStatuses.aliceReady).toBe(200)
      expect(setupStatuses.bobReady).toBe(200)
      expect(firstDropStatus).toBe(200)
      expect(cooldownStatus).toBe(429)
    })
  })

  test.describe("when active drops already reach the concurrency cap", () => {
    let setupStatuses: {
      planterRole: number
      decoratorRole: number
      aliceReady: number
      bobReady: number
    }
    let cappedStatus: number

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
        redisKeys.levelTwoTeam(scenario.gameId, scenario.teamId),
        "lastDropAt",
        TEST_FIXTURES.staleDropTimestamp,
        "activeDrops",
        JSON.stringify([
          {
            dropId: "drop-1",
            kind: "standard",
            targetX: 50,
            points: 10,
            startedAt: TEST_FIXTURES.staleDropTimestamp,
          },
          {
            dropId: "drop-2",
            kind: "standard",
            targetX: 50,
            points: 10,
            startedAt: TEST_FIXTURES.staleDropTimestamp,
          },
          {
            dropId: "drop-3",
            kind: "standard",
            targetX: 50,
            points: 10,
            startedAt: TEST_FIXTURES.staleDropTimestamp,
          },
        ])
      )

      cappedStatus = (
        await scenario.bobSession.post(
          gameApiPaths.levelTwoDecorator(scenario.gameId),
          {
            data: { action: "drop", kind: "standard", targetX: 50 },
          }
        )
      ).status()
    })

    test("returns 409 for an additional drop", () => {
      expect(setupStatuses.planterRole).toBe(200)
      expect(setupStatuses.decoratorRole).toBe(200)
      expect(setupStatuses.aliceReady).toBe(200)
      expect(setupStatuses.bobReady).toBe(200)
      expect(cappedStatus).toBe(409)
    })
  })

  test.describe("when a landed ornament misses and then lands again", () => {
    let setupStatuses: {
      planterRole: number
      decoratorRole: number
      aliceReady: number
      bobReady: number
    }
    let missedStatus: number
    let missedBody: unknown
    let duplicateStatus: number
    let revisionBeforeDuplicate: string | null
    let revisionAfterDuplicate: string | null
    let subsequentStatus: number
    let subsequentBody: unknown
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
        redisKeys.levelTwoTeam(scenario.gameId, scenario.teamId),
        "treePositionX",
        "50",
        "treeMode",
        "planted"
      )

      const dropResponse = await scenario.bobSession.post(
        gameApiPaths.levelTwoDecorator(scenario.gameId),
        { data: { action: "drop", kind: "standard", targetX: 0 } }
      )
      const dropBody = (await dropResponse.json()) as {
        activeDrops: Array<{ dropId: string }>
      }
      const missed = await scenario.bobSession.post(
        gameApiPaths.levelTwoDecorator(scenario.gameId),
        {
          data: { action: "land", dropId: dropBody.activeDrops[0]!.dropId },
        }
      )
      missedStatus = missed.status()
      missedBody = await missed.json()

      revisionBeforeDuplicate = await scenario.redis.hget(
        redisKeys.game(scenario.gameId),
        "revision"
      )
      duplicateStatus = (
        await scenario.bobSession.post(
          gameApiPaths.levelTwoDecorator(scenario.gameId),
          {
            data: { action: "land", dropId: dropBody.activeDrops[0]!.dropId },
          }
        )
      ).status()
      revisionAfterDuplicate = await scenario.redis.hget(
        redisKeys.game(scenario.gameId),
        "revision"
      )

      await scenario.redis.hset(
        redisKeys.levelTwoTeam(scenario.gameId, scenario.teamId),
        "lastDropAt",
        TEST_FIXTURES.staleDropTimestamp
      )
      const subsequentDrop = await scenario.bobSession.post(
        gameApiPaths.levelTwoDecorator(scenario.gameId),
        { data: { action: "drop", kind: "standard", targetX: 50 } }
      )
      const subsequentDropBody = (await subsequentDrop.json()) as {
        activeDrops: Array<{ dropId: string }>
      }
      const subsequentLand = await scenario.bobSession.post(
        gameApiPaths.levelTwoDecorator(scenario.gameId),
        {
          data: {
            action: "land",
            dropId: subsequentDropBody.activeDrops[0]!.dropId,
          },
        }
      )
      subsequentStatus = subsequentLand.status()
      subsequentBody = await subsequentLand.json()
      finalState = await gameRead(scenario.roomSession, scenario.gameId)
    })

    test("returns no award for the miss and no revision update for the duplicate", () => {
      expect(setupStatuses.planterRole).toBe(200)
      expect(setupStatuses.decoratorRole).toBe(200)
      expect(setupStatuses.aliceReady).toBe(200)
      expect(setupStatuses.bobReady).toBe(200)
      expect(missedStatus).toBe(200)
      expect(missedBody).toMatchObject({
        landed: false,
        award: 0,
        levelTwoPoints: 0,
      })
      expect(duplicateStatus).toBe(400)
      expect(revisionAfterDuplicate).toBe(revisionBeforeDuplicate)
      expect(subsequentStatus).toBe(200)
      expect(subsequentBody).toMatchObject({ landed: true, award: 10 })
      const team = finalState.levels[2]!.teamsById[scenario.teamId]
      expect(team.activeDrops).toHaveLength(0)
      expect(team.hungOrnaments).toHaveLength(1)
      expect(team.levelTwoPoints).toBe(10)
    })
  })
})
