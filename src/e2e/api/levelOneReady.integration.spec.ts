import { expect, test } from "@/e2e/resources/test"
import { gameRead } from "@/e2e/resources/games"
import { gameApiPaths } from "@/e2e/resources/gameApiPaths"
import { createLevelOneScenario } from "@/e2e/resources/levelOneTestHelpers"
import { createTestRedisClient } from "@/e2e/resources/redis"
import { redisKeys } from "@/game/api/redis/redisKeys"

test.describe("Level One readiness", () => {
  const TEST_FIXTURES = {
    stalePlayerId: "removed-player-id",
  } as const

  let redis: ReturnType<typeof createTestRedisClient>
  let scenario: Awaited<ReturnType<typeof createLevelOneScenario>>

  test.beforeEach(async ({ playwright }) => {
    scenario = await createLevelOneScenario(playwright)
    redis = createTestRedisClient()
  })

  test.afterEach(async () => {
    await redis.quit()
    await scenario.dispose()
  })

  test.describe("when the lobby transition initializes Level One", () => {
    let state: Awaited<ReturnType<typeof gameRead>>

    test.beforeEach(async () => {
      state = await gameRead(scenario.roomSession, scenario.gameId)
    })

    test("exposes public-ready instructions state", () => {
      expect(state.levels[1]).toMatchObject({
        roundStatus: "level_instructions",
        roundStartedAt: null,
        roundEndsAt: null,
        readinessByPlayerId: {
          [scenario.alicePlayerId]: false,
          [scenario.bobPlayerId]: false,
        },
        players: {
          [scenario.alicePlayerId]: {
            activeLyric: null,
            passedQueue: [],
            answeredLyricIds: [],
          },
          [scenario.bobPlayerId]: {
            activeLyric: null,
            passedQueue: [],
            answeredLyricIds: [],
          },
        },
      })
    })
  })

  test.describe("when public readiness is read from the snapshot", () => {
    test.describe("before confirmation", () => {
      let state: Awaited<ReturnType<typeof gameRead>>

      test.beforeEach(async () => {
        state = await gameRead(scenario.roomSession, scenario.gameId)
      })

      test("returns false for both players", () => {
        expect(state.levels[1]!.readinessByPlayerId).toEqual({
          [scenario.alicePlayerId]: false,
          [scenario.bobPlayerId]: false,
        })
      })
    })

    test.describe("after confirmation", () => {
      let state: Awaited<ReturnType<typeof gameRead>>

      test.beforeEach(async () => {
        await scenario.aliceSession.post(
          gameApiPaths.levelOneReady(scenario.gameId)
        )
        state = await gameRead(scenario.roomSession, scenario.gameId)
      })

      test("returns true for the confirmed player", () => {
        expect(state.levels[1]!.readinessByPlayerId).toEqual({
          [scenario.alicePlayerId]: true,
          [scenario.bobPlayerId]: false,
        })
      })
    })

    test.describe("after cancellation", () => {
      let state: Awaited<ReturnType<typeof gameRead>>

      test.beforeEach(async () => {
        await scenario.aliceSession.post(
          gameApiPaths.levelOneReady(scenario.gameId)
        )
        await scenario.aliceSession.delete(
          gameApiPaths.levelOneReady(scenario.gameId)
        )
        state = await gameRead(scenario.roomSession, scenario.gameId)
      })

      test("returns false for both players", () => {
        expect(state.levels[1]!.readinessByPlayerId).toEqual({
          [scenario.alicePlayerId]: false,
          [scenario.bobPlayerId]: false,
        })
      })
    })
  })

  test.describe("when the final claimed player confirms ready", () => {
    let responseStatus: number
    let state: Awaited<ReturnType<typeof gameRead>>

    test.beforeEach(async () => {
      expect(
        (
          await scenario.aliceSession.post(
            gameApiPaths.levelOneReady(scenario.gameId)
          )
        ).status()
      ).toBe(200)
      responseStatus = (
        await scenario.bobSession.post(
          gameApiPaths.levelOneReady(scenario.gameId)
        )
      ).status()
      state = await gameRead(scenario.roomSession, scenario.gameId)
    })

    test("starts the 15-second countdown exactly once", () => {
      expect(responseStatus).toBe(200)
      const level = state.levels[1]!
      expect(level.roundStatus).toBe("level_countdown")
      expect(new Date(level.roundEndsAt!).getTime()).toBe(
        new Date(level.roundStartedAt!).getTime() + 15_000
      )
    })
  })

  test.describe("when the round is active or complete", () => {
    test.describe("after the round starts", () => {
      let state: Awaited<ReturnType<typeof gameRead>>

      test.beforeEach(async () => {
        await scenario.aliceSession.post(
          gameApiPaths.levelOneReady(scenario.gameId)
        )
        await scenario.bobSession.post(
          gameApiPaths.levelOneReady(scenario.gameId)
        )
        state = await gameRead(scenario.roomSession, scenario.gameId)
      })

      test("exposes false readiness for every player", () => {
        expect(state.levels[1]!.roundStatus).toBe("level_countdown")
        expect(state.levels[1]!.readinessByPlayerId).toEqual({
          [scenario.alicePlayerId]: false,
          [scenario.bobPlayerId]: false,
        })
      })
    })

    test.describe("after round completion", () => {
      let state: Awaited<ReturnType<typeof gameRead>>

      test.beforeEach(async () => {
        await redis.hset(
          redisKeys.levelOne(scenario.gameId),
          "roundStatus",
          "level_complete",
          "roundStartedAt",
          "2026-12-12T19:00:00.000Z",
          "roundEndsAt",
          "2026-12-12T19:02:00.000Z",
          "completedAt",
          "2026-12-12T19:02:00.000Z",
          `passedAny:${scenario.teamId}`,
          "false",
          `completionBonus:${scenario.teamId}`,
          "false"
        )
        state = await gameRead(scenario.roomSession, scenario.gameId)
      })

      test("keeps readiness false for every player", () => {
        expect(state.levels[1]!.readinessByPlayerId).toEqual({
          [scenario.alicePlayerId]: false,
          [scenario.bobPlayerId]: false,
        })
      })
    })
  })

  test.describe("when readiness contains a stale player entry", () => {
    let state: Awaited<ReturnType<typeof gameRead>>

    test.beforeEach(async () => {
      expect(
        (
          await scenario.aliceSession.post(
            gameApiPaths.levelOneReady(scenario.gameId)
          )
        ).status()
      ).toBe(200)
      await redis.srem(
        redisKeys.levelOneReady(scenario.gameId),
        scenario.alicePlayerId
      )
      await redis.sadd(
        redisKeys.levelOneReady(scenario.gameId),
        TEST_FIXTURES.stalePlayerId
      )
      expect(
        (
          await scenario.bobSession.post(
            gameApiPaths.levelOneReady(scenario.gameId)
          )
        ).status()
      ).toBe(200)
      state = await gameRead(scenario.roomSession, scenario.gameId)
    })

    test("does not start until every registered player is ready", () => {
      expect(state.levels[1]!.roundStatus).toBe("level_instructions")
    })
  })

  test.describe("when a ready player cancels before the round starts", () => {
    let state: Awaited<ReturnType<typeof gameRead>>

    test.beforeEach(async () => {
      await scenario.aliceSession.post(
        gameApiPaths.levelOneReady(scenario.gameId)
      )
      await scenario.aliceSession.delete(
        gameApiPaths.levelOneReady(scenario.gameId)
      )
      state = await gameRead(scenario.roomSession, scenario.gameId)
    })

    test("retains instructions state", () => {
      expect(state.levels[1]!.roundStatus).toBe("level_instructions")
      expect(state.levels[1]!.roundStartedAt).toBeNull()
    })
  })

  test.describe("when readiness is cancelled after countdown expires", () => {
    let cancelStatus: number
    let state: Awaited<ReturnType<typeof gameRead>>

    test.beforeEach(async () => {
      await scenario.aliceSession.post(
        gameApiPaths.levelOneReady(scenario.gameId)
      )
      await scenario.bobSession.post(
        gameApiPaths.levelOneReady(scenario.gameId)
      )

      const levelKey = redisKeys.levelOne(scenario.gameId)
      const now = Date.now()
      await redis.hset(
        levelKey,
        "roundStartedAt",
        new Date(now - 16_000).toISOString(),
        "roundEndsAt",
        new Date(now - 1_000).toISOString()
      )

      cancelStatus = (
        await scenario.aliceSession.delete(
          gameApiPaths.levelOneReady(scenario.gameId)
        )
      ).status()
      state = await gameRead(scenario.roomSession, scenario.gameId)
    })

    test("does not revert expired countdown to instructions", () => {
      expect(cancelStatus).toBe(409)
      expect(state.levels[1]!.roundStatus).toBe("level_in_progress")
      expect(state.levels[1]!.completedAt).toBeNull()
    })
  })

  test.describe("when the final ready confirmation races a draw", () => {
    let readyStatus: number
    let drawStatus: number
    let state: Awaited<ReturnType<typeof gameRead>>

    test.beforeEach(async () => {
      expect(
        (
          await scenario.aliceSession.post(
            gameApiPaths.levelOneReady(scenario.gameId)
          )
        ).status()
      ).toBe(200)
      const [ready, draw] = await Promise.all([
        scenario.bobSession.post(gameApiPaths.levelOneReady(scenario.gameId)),
        scenario.aliceSession.post(gameApiPaths.levelOneNext(scenario.gameId)),
      ])
      readyStatus = ready.status()
      drawStatus = draw.status()
      state = await gameRead(scenario.roomSession, scenario.gameId)
    })

    test("starts the round without prematurely expiring it", () => {
      expect(readyStatus).toBe(200)
      expect(drawStatus).toBe(409)
      expect(state.levels[1]!.roundStatus).toBe("level_countdown")
      expect(
        state.levels[1]!.players[scenario.alicePlayerId]!.activeLyric
      ).not.toBeNull()
      expect(
        state.levels[1]!.players[scenario.bobPlayerId]!.activeLyric
      ).not.toBeNull()
      expect(state.levels[1]!.completedAt).toBeNull()
    })
  })
})
