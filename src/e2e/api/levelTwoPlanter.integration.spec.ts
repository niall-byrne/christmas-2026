import { gameApiPaths } from "@/e2e/resources/gameApiPaths"
import { gameRead } from "@/e2e/resources/games"
import {
  createLevelTwoScenario,
  startLevelTwoRound,
  type LevelTwoScenario,
} from "@/e2e/resources/levelTwoTestHelpers"
import { expect, test } from "@/e2e/resources/test"
import { redisKeys } from "@/game/api/redis/redisKeys"

test.describe("Level Two planter route", () => {
  let scenario: LevelTwoScenario

  test.beforeEach(async ({ playwright }) => {
    scenario = await createLevelTwoScenario(playwright)
  })

  test.afterEach(async () => {
    await scenario.dispose()
  })

  test.describe("when planting before the round starts", () => {
    let status: number
    let revisionBefore: string | null
    let revisionAfter: string | null
    let stateBefore: Awaited<ReturnType<typeof gameRead>>
    let stateAfter: Awaited<ReturnType<typeof gameRead>>

    test.beforeEach(async () => {
      stateBefore = await gameRead(scenario.roomSession, scenario.gameId)
      revisionBefore = await scenario.redis.hget(
        redisKeys.game(scenario.gameId),
        "revision"
      )
      status = (
        await scenario.aliceSession.post(
          gameApiPaths.levelTwoPlanter(scenario.gameId),
          {
            data: { action: "plant", positionX: 50 },
          }
        )
      ).status()
      revisionAfter = await scenario.redis.hget(
        redisKeys.game(scenario.gameId),
        "revision"
      )
      stateAfter = await gameRead(scenario.roomSession, scenario.gameId)
    })

    test("returns ROUND_EXPIRED without changing state or revision", () => {
      expect(status).toBe(410)
      expect(revisionAfter).toBe(revisionBefore)
      expect(stateAfter).toEqual(stateBefore)
    })
  })

  test.describe("when planting below the minimum lane position", () => {
    let setupStatuses: {
      planterRole: number
      decoratorRole: number
      aliceReady: number
      bobReady: number
    }
    let status: number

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

      status = (
        await scenario.aliceSession.post(
          gameApiPaths.levelTwoPlanter(scenario.gameId),
          {
            data: { action: "plant", positionX: 10 },
          }
        )
      ).status()
    })

    test("returns INVALID_PLANT_POSITION", () => {
      expect(setupStatuses.planterRole).toBe(200)
      expect(setupStatuses.decoratorRole).toBe(200)
      expect(setupStatuses.aliceReady).toBe(200)
      expect(setupStatuses.bobReady).toBe(200)
      expect(status).toBe(400)
    })
  })

  test.describe("when a client position would leave a plant at the minimum position", () => {
    let responseStatus: number
    let teamBefore: Record<string, string>
    let teamAfter: Record<string, string>
    let revisionBefore: string | null
    let revisionAfter: string | null

    test.beforeEach(async () => {
      await startLevelTwoRound(scenario)
      const teamKey = redisKeys.levelTwoTeam(scenario.gameId, scenario.teamId)
      await scenario.redis.hset(
        teamKey,
        "treePositionX",
        "3",
        "treeLastUpdatedAt",
        new Date(Date.now() + 10_000).toISOString(),
        "treeSyncGraceRemaining",
        "0"
      )
      teamBefore = await scenario.redis.hgetall(teamKey)
      revisionBefore = await scenario.redis.hget(
        redisKeys.game(scenario.gameId),
        "revision"
      )
      responseStatus = (
        await scenario.aliceSession.post(
          gameApiPaths.levelTwoPlanter(scenario.gameId),
          { data: { action: "plant", positionX: 20 } }
        )
      ).status()
      teamAfter = await scenario.redis.hgetall(teamKey)
      revisionAfter = await scenario.redis.hget(
        redisKeys.game(scenario.gameId),
        "revision"
      )
    })

    test("rejects without consuming grace or changing team state", () => {
      expect(responseStatus).toBe(400)
      expect(teamAfter).toEqual(teamBefore)
      expect(revisionAfter).toBe(revisionBefore)
    })
  })

  test.describe("when movement actions run during the active round", () => {
    let setupStatuses: {
      planterRole: number
      decoratorRole: number
      aliceReady: number
      bobReady: number
    }
    let moveStatus: number
    let moveBody: { acceptedPositionX: number }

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

      const moveResponse = await scenario.aliceSession.post(
        gameApiPaths.levelTwoPlanter(scenario.gameId),
        { data: { action: "move_right", positionX: 20 } }
      )
      moveStatus = moveResponse.status()
      moveBody = await moveResponse.json()
    })

    test("returns an accepted position inside the movement envelope", () => {
      expect(setupStatuses.planterRole).toBe(200)
      expect(setupStatuses.decoratorRole).toBe(200)
      expect(setupStatuses.aliceReady).toBe(200)
      expect(setupStatuses.bobReady).toBe(200)
      expect(moveStatus).toBe(200)
      expect(moveBody.acceptedPositionX).toBeGreaterThanOrEqual(0)
      expect(moveBody.acceptedPositionX).toBeLessThanOrEqual(20)
    })
  })

  test.describe("when a plant lock expires before a movement request", () => {
    let responseBody: { acceptedPositionX: number }

    test.beforeEach(async () => {
      await startLevelTwoRound(scenario)
      await scenario.redis.hset(
        redisKeys.levelTwoTeam(scenario.gameId, scenario.teamId),
        "treePositionX",
        "20",
        "treeMode",
        "planting",
        "treePlantReadyAt",
        new Date(Date.now() - 1_000).toISOString(),
        "treeLastUpdatedAt",
        "2020-01-01T00:00:00.000Z"
      )
      const response = await scenario.aliceSession.post(
        gameApiPaths.levelTwoPlanter(scenario.gameId),
        { data: { action: "sync_position", positionX: 100 } }
      )
      responseBody = await response.json()
    })

    test("allows movement only from the authoritative lock release", () => {
      expect(responseBody.acceptedPositionX).toBeGreaterThanOrEqual(20)
      expect(responseBody.acceptedPositionX).toBeLessThanOrEqual(40)
    })
  })

  test.describe("when position reports arrive inside the minimum sync interval", () => {
    let firstResponseBody: { acceptedPositionX: number }
    let secondResponseBody: { acceptedPositionX: number }

    test.beforeEach(async () => {
      await startLevelTwoRound(scenario)
      await scenario.redis.hset(
        redisKeys.levelTwoTeam(scenario.gameId, scenario.teamId),
        "treePositionX",
        "0",
        "treeLastUpdatedAt",
        new Date(Date.now() - 500).toISOString()
      )
      const firstResponse = await scenario.aliceSession.post(
        gameApiPaths.levelTwoPlanter(scenario.gameId),
        { data: { action: "sync_position", positionX: 20 } }
      )
      firstResponseBody = await firstResponse.json()
      const response = await scenario.aliceSession.post(
        gameApiPaths.levelTwoPlanter(scenario.gameId),
        { data: { action: "sync_position", positionX: 20 } }
      )
      secondResponseBody = await response.json()
    })

    test("does not restore a fresh grace allowance for the rapid report", () => {
      expect(secondResponseBody.acceptedPositionX).toBe(
        firstResponseBody.acceptedPositionX
      )
    })
  })

  test.describe("when a planting timer completes", () => {
    let status: number
    let state: Awaited<ReturnType<typeof gameRead>>

    test.beforeEach(async () => {
      await startLevelTwoRound(scenario)
      await scenario.redis.hset(
        redisKeys.levelTwoTeam(scenario.gameId, scenario.teamId),
        "treePositionX",
        "20",
        "treeMode",
        "planting",
        "treePlantReadyAt",
        "2020-01-01T00:00:00.000Z",
        "treeLastUpdatedAt",
        "2020-01-01T00:00:00.000Z"
      )
      status = (
        await scenario.aliceSession.post(
          gameApiPaths.levelTwoPlanter(scenario.gameId),
          { data: { action: "sync_position", positionX: 20 } }
        )
      ).status()
      state = await gameRead(scenario.roomSession, scenario.gameId)
    })

    test("transitions the tree to planted", () => {
      const team = state.levels[2]!.teamsById[scenario.teamId]
      expect(status).toBe(200)
      expect(team.tree.mode).toBe("planted")
      expect(team.tree.stationarySince).not.toBeNull()
    })
  })

  test.describe("when a retreating dog reaches the right edge", () => {
    let status: number
    let state: Awaited<ReturnType<typeof gameRead>>

    test.beforeEach(async () => {
      await startLevelTwoRound(scenario)
      await scenario.redis.hset(
        redisKeys.levelTwoTeam(scenario.gameId, scenario.teamId),
        "dogStatus",
        "retreating",
        "dogPositionX",
        "99",
        "dogLastUpdatedAt",
        "2020-01-01T00:00:00.000Z"
      )
      status = (
        await scenario.aliceSession.post(
          gameApiPaths.levelTwoPlanter(scenario.gameId),
          {
            data: { action: "sync_position", positionX: 20, dogPositionX: 100 },
          }
        )
      ).status()
      state = await gameRead(scenario.roomSession, scenario.gameId)
    })

    test("transitions the dog to hidden at the right edge", () => {
      const team = state.levels[2]!.teamsById[scenario.teamId]
      expect(status).toBe(200)
      expect(team.dog.status).toBe("hidden")
      expect(team.dog.positionX).toBe(100)
    })
  })

  test.describe("when a tackle lock expires", () => {
    let status: number
    let state: Awaited<ReturnType<typeof gameRead>>

    test.beforeEach(async () => {
      await startLevelTwoRound(scenario)
      await scenario.redis.hset(
        redisKeys.levelTwoTeam(scenario.gameId, scenario.teamId),
        "treeMode",
        "tackled",
        "treeTackledUntil",
        "2020-01-01T00:00:00.000Z",
        "treePositionX",
        "0"
      )
      status = (
        await scenario.aliceSession.post(
          gameApiPaths.levelTwoPlanter(scenario.gameId),
          { data: { action: "sync_position", positionX: 0 } }
        )
      ).status()
      state = await gameRead(scenario.roomSession, scenario.gameId)
    })

    test("returns the tree to idle after the tackle lock", () => {
      const team = state.levels[2]!.teamsById[scenario.teamId]
      expect(status).toBe(200)
      expect(team.tree.mode).toBe("idle")
      expect(team.tree.tackledUntil).toBeNull()
    })
  })

  test.describe("when the client supplies a chasing dog position", () => {
    let responseStatus: number
    let responseBody: { acceptedDogPositionX: number }
    let state: Awaited<ReturnType<typeof gameRead>>

    test.beforeEach(async () => {
      await startLevelTwoRound(scenario)
      await scenario.redis.hset(
        redisKeys.levelTwoTeam(scenario.gameId, scenario.teamId),
        "treePositionX",
        "0",
        "treeMode",
        "planted",
        "dogStatus",
        "chasing",
        "dogPositionX",
        "70",
        "dogLastUpdatedAt",
        new Date(Date.now() - 1_000).toISOString()
      )
      const response = await scenario.aliceSession.post(
        gameApiPaths.levelTwoPlanter(scenario.gameId),
        { data: { action: "sync_position", positionX: 0, dogPositionX: 52 } }
      )
      responseStatus = response.status()
      responseBody = await response.json()
      state = await gameRead(scenario.roomSession, scenario.gameId)
    })

    test("advances the supplied position for the elapsed interval only once", () => {
      const team = state.levels[2]!.teamsById[scenario.teamId]
      expect(responseStatus).toBe(200)
      expect(responseBody.acceptedDogPositionX).toBe(52)
      expect(team.dog.positionX).toBe(52)
      expect(team.dog.status).toBe("chasing")
    })
  })

  test.describe("when a chasing dog misses a planter at lane zero", () => {
    let status: number
    let state: Awaited<ReturnType<typeof gameRead>>

    test.beforeEach(async () => {
      await startLevelTwoRound(scenario)
      await scenario.redis.hset(
        redisKeys.levelTwoTeam(scenario.gameId, scenario.teamId),
        "treePositionX",
        "0",
        "treeMode",
        "planted",
        "dogStatus",
        "chasing",
        "dogPositionX",
        "100",
        "dogLastUpdatedAt",
        "2020-01-01T00:00:00.000Z"
      )

      status = (
        await scenario.aliceSession.post(
          gameApiPaths.levelTwoPlanter(scenario.gameId),
          { data: { action: "sync_position", positionX: 0, dogPositionX: 50 } }
        )
      ).status()
      state = await gameRead(scenario.roomSession, scenario.gameId)
    })

    test("retires without touching the planted tree or score", () => {
      const team = state.levels[2]!.teamsById[scenario.teamId]
      expect(status).toBe(200)
      expect(team.tree.positionX).toBe(0)
      expect(team.tree.mode).toBe("planted")
      expect(team.dog.status).toBe("retreating")
    })
  })

  test.describe("when a sync_position action triggers an NPC tackle", () => {
    let setupStatuses: {
      planterRole: number
      decoratorRole: number
      aliceReady: number
      bobReady: number
    }
    let tackleStatus: number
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
        redisKeys.team(scenario.gameId, scenario.teamId),
        "score",
        "25"
      )
      await scenario.redis.hset(
        redisKeys.levelTwoTeam(scenario.gameId, scenario.teamId),
        "treePositionX",
        "50",
        "treeMode",
        "planted",
        "levelTwoPoints",
        "25",
        "remainingExpensiveOrnaments",
        "3",
        "dogStatus",
        "chasing",
        "dogPositionX",
        "100",
        "dogLastUpdatedAt",
        "2020-01-01T00:00:00.000Z",
        "hungOrnaments",
        JSON.stringify([
          {
            id: "hung-1",
            kind: "standard",
            offsetX: 50,
            offsetY: 0,
            points: 10,
            hungAt: new Date().toISOString(),
          },
        ])
      )

      tackleStatus = (
        await scenario.aliceSession.post(
          gameApiPaths.levelTwoPlanter(scenario.gameId),
          {
            data: { action: "sync_position", positionX: 50, dogPositionX: 50 },
          }
        )
      ).status()
      state = await gameRead(scenario.roomSession, scenario.gameId)
    })

    test("resets tree and ornament state while preserving expensive quota", () => {
      const team = state.levels[2]!.teamsById[scenario.teamId]
      expect(setupStatuses.planterRole).toBe(200)
      expect(setupStatuses.decoratorRole).toBe(200)
      expect(setupStatuses.aliceReady).toBe(200)
      expect(setupStatuses.bobReady).toBe(200)
      expect(tackleStatus).toBe(200)
      expect(team.tree.positionX).toBe(0)
      expect(team.tree.mode).toBe("tackled")
      expect(team.hungOrnaments).toHaveLength(0)
      expect(team.levelTwoPoints).toBe(0)
      expect(team.remainingExpensiveOrnaments).toBe(3)
    })
  })
})
