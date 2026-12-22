import type { APIRequestContext } from "@playwright/test"
import type { GameReadResponse } from "@/contracts/game/api/data/game"
import { expect, test } from "@/e2e/resources/test"
import { createApiContext } from "@/e2e/resources/api"
import { TEST_FIXTURES } from "@/e2e/resources/fixtures"
import { gameApiPaths } from "@/e2e/resources/gameApiPaths"
import { gameRead } from "@/e2e/resources/games"
import {
  createLevelTwoScenario,
  createCompletedGameScenario,
} from "@/e2e/resources/levelTwoTestHelpers"
import {
  subscribeToGameStateEvents,
  waitForGameStateSubscribers,
} from "@/e2e/resources/redis"
import { redisKeys } from "@/game/api/redis/redisKeys"

const TEST_CASE = {
  password: "new-room-password",
  anotherPassword: "another-room-password",
} as const

type CompletedScenario = Awaited<ReturnType<typeof createCompletedGameScenario>>
type CompletedSnapshot = Extract<
  GameReadResponse,
  { game: { currentLevel: 3 } }
>

async function createRematch(
  context: APIRequestContext,
  gameId: string,
  password: string = TEST_CASE.password
) {
  return context.post(gameApiPaths.rematch(gameId), { data: { password } })
}

async function gameRootKeys(scenario: { redis: CompletedScenario["redis"] }) {
  return (await scenario.redis.keys("game:*"))
    .filter((key) => /^game:[a-f0-9]{24}$/.test(key))
    .sort()
}

async function expectCompletedSnapshotRematch(
  scenario: CompletedScenario,
  gameId: string,
  password: string
) {
  const snapshot = await gameRead(scenario.roomSession, scenario.gameId)
  expect(snapshot.game.currentLevel).toBe(3)
  if (snapshot.game.currentLevel !== 3) throw new Error("Expected completion")
  expect(snapshot.game.completion.rematch).toEqual({ gameId, password })
  return snapshot as CompletedSnapshot
}

test.describe("Play Again API", () => {
  test.describe.configure({ timeout: 60_000 })

  let scenario: CompletedScenario

  test.beforeEach(async ({ playwright }) => {
    scenario = await createCompletedGameScenario(playwright)
  })

  test.afterEach(async () => {
    await scenario?.dispose()
  })

  test("creates an empty lobby while preserving the completed game", async ({
    playwright,
  }) => {
    const original = scenario.snapshot as CompletedSnapshot
    const beforeRevision = Number(
      await scenario.redis.hget(redisKeys.game(scenario.gameId), "revision")
    )

    const response = await createRematch(scenario.aliceSession, scenario.gameId)
    expect(response.status()).toBe(201)
    const body = (await response.json()) as {
      gameId: string
      name: string
      level: number
    }
    expect(body).toEqual({
      gameId: expect.stringMatching(/^[a-f0-9]{24}$/),
      name: TEST_FIXTURES.game.name,
      level: 0,
    })

    const rematchSession = await createApiContext(playwright)
    try {
      const join = await rematchSession.post(
        `/api/v1/games/${body.gameId}/join`,
        { data: { password: TEST_CASE.password } }
      )
      expect(join.status()).toBe(200)
      const rematch = await gameRead(rematchSession, body.gameId)
      expect(rematch.game).toMatchObject({
        gameId: body.gameId,
        name: TEST_FIXTURES.game.name,
        currentLevel: 0,
        recipients: ["Alice", "Bob"],
      })
      expect(rematch.players).toEqual([])
      expect(rematch.teams).toEqual([])
      expect(
        await scenario.redis.hget(redisKeys.game(body.gameId), "bonus_card")
      ).toBe(TEST_FIXTURES.game.bonusCard)
      const cards = (
        await scenario.redis.hvals(redisKeys.cards(body.gameId))
      ).map((entry) => JSON.parse(entry))
      expect(cards).toHaveLength(TEST_FIXTURES.game.cards.length)
      expect(cards).toEqual(expect.arrayContaining(TEST_FIXTURES.game.cards))
    } finally {
      await rematchSession.dispose()
    }

    const completed = await expectCompletedSnapshotRematch(
      scenario,
      body.gameId,
      TEST_CASE.password
    )
    expect(completed.game.currentLevel).toBe(3)
    expect(completed.game.completion.bonusCard).toBe(
      original.game.completion.bonusCard
    )
    expect(completed.game.completion.cards).toEqual(
      original.game.completion.cards
    )
    expect(completed.game.revision).toBe(beforeRevision + 1)
  })

  test("preserves recipient names that were never claimed", async ({
    playwright,
  }) => {
    await scenario.redis.hset(
      redisKeys.cards(scenario.gameId),
      "unclaimed",
      JSON.stringify({ recipient: "Unclaimed", identifier: "card-unclaimed" })
    )
    const original = await gameRead(scenario.roomSession, scenario.gameId)
    expect(original.game.recipients).toEqual(["Alice", "Bob", "Unclaimed"])
    expect(original.players.map((player) => player.name)).toEqual(
      expect.arrayContaining(["Alice", "Bob"])
    )

    const response = await createRematch(scenario.aliceSession, scenario.gameId)
    expect(response.status()).toBe(201)
    const { gameId } = (await response.json()) as { gameId: string }

    const rematchSession = await createApiContext(playwright)
    try {
      expect(
        (
          await rematchSession.post(`/api/v1/games/${gameId}/join`, {
            data: { password: TEST_CASE.password },
          })
        ).status()
      ).toBe(200)
      const rematch = await gameRead(rematchSession, gameId)
      expect(rematch.game.recipients).toEqual(["Alice", "Bob", "Unclaimed"])
      expect(rematch.players).toEqual([])
    } finally {
      await rematchSession.dispose()
    }
  })

  test("reuses the existing rematch without creating another lobby", async () => {
    const first = await createRematch(scenario.aliceSession, scenario.gameId)
    expect(first.status()).toBe(201)
    const firstBody = (await first.json()) as { gameId: string }
    const keysAfterFirst = await gameRootKeys(scenario)

    const second = await createRematch(
      scenario.bobSession,
      scenario.gameId,
      TEST_CASE.anotherPassword
    )
    expect(second.status()).toBe(201)
    expect(await second.json()).toMatchObject({ gameId: firstBody.gameId })
    expect(await gameRootKeys(scenario)).toEqual(keysAfterFirst)
    await expectCompletedSnapshotRematch(
      scenario,
      firstBody.gameId,
      TEST_CASE.password
    )
  })

  test("serializes concurrent rematch requests into one lobby", async () => {
    const [aliceResponse, bobResponse] = await Promise.all([
      createRematch(scenario.aliceSession, scenario.gameId, TEST_CASE.password),
      createRematch(
        scenario.bobSession,
        scenario.gameId,
        TEST_CASE.anotherPassword
      ),
    ])
    expect([aliceResponse.status(), bobResponse.status()]).toEqual([201, 201])
    const aliceBody = (await aliceResponse.json()) as { gameId: string }
    const bobBody = (await bobResponse.json()) as { gameId: string }
    expect(bobBody.gameId).toBe(aliceBody.gameId)
    expect(await gameRootKeys(scenario)).toHaveLength(2)

    const rematchPassword = await scenario.redis.hget(
      redisKeys.game(scenario.gameId),
      "rematch_password"
    )
    expect(rematchPassword).not.toBeNull()
    const completed = await expectCompletedSnapshotRematch(
      scenario,
      aliceBody.gameId,
      rematchPassword!
    )
    expect(completed.game.completion.rematch?.password).toMatch(
      new RegExp(`^(?:${TEST_CASE.password}|${TEST_CASE.anotherPassword})$`)
    )
  })

  test("publishes and persists one rematch snapshot", async () => {
    const subscriber = await subscribeToGameStateEvents(scenario.gameId)
    const revisionBefore = Number(
      await scenario.redis.hget(redisKeys.game(scenario.gameId), "revision")
    )
    try {
      await waitForGameStateSubscribers(scenario.gameId)
      const response = await createRematch(
        scenario.aliceSession,
        scenario.gameId
      )
      expect(response.status()).toBe(201)
      const { gameId } = (await response.json()) as { gameId: string }

      const event = (await subscriber.nextMessage()) as {
        type: string
        data: Awaited<ReturnType<typeof gameRead>>
      }
      expect(event).toEqual({
        type: "game.state.changed",
        data: await expectCompletedSnapshotRematch(
          scenario,
          gameId,
          TEST_CASE.password
        ),
      })
      expect(event.data.game.revision).toBe(revisionBefore + 1)
      expect(await subscriber.hasMessageAfterPing()).toBe(false)
    } finally {
      await subscriber.close()
    }
  })

  test("rejects blank and over-limit passwords", async () => {
    for (const password of ["   ", "a".repeat(129)]) {
      const response = await createRematch(
        scenario.aliceSession,
        scenario.gameId,
        password
      )
      expect(response.status()).toBe(400)
    }

    const snapshot = await gameRead(scenario.roomSession, scenario.gameId)
    expect(snapshot.game.currentLevel).toBe(3)
    if (snapshot.game.currentLevel !== 3) throw new Error("Expected completion")
    expect(snapshot.game.completion.rematch).toBeUndefined()
    expect(await gameRootKeys(scenario)).toHaveLength(1)
  })

  test("accepts a 128-character password", async () => {
    const password = "a".repeat(128)
    const response = await createRematch(
      scenario.aliceSession,
      scenario.gameId,
      password
    )
    expect(response.status()).toBe(201)
    const { gameId } = (await response.json()) as { gameId: string }
    await expectCompletedSnapshotRematch(scenario, gameId, password)
  })

  test("does not expose the rematch password without room authorization", async ({
    playwright,
  }) => {
    const response = await createRematch(scenario.aliceSession, scenario.gameId)
    expect(response.status()).toBe(201)

    const unauthorized = await createApiContext(playwright)
    try {
      const snapshotResponse = await unauthorized.get(
        `/api/v1/games/${scenario.gameId}`
      )
      expect(snapshotResponse.status()).toBe(401)
      expect(await snapshotResponse.text()).not.toContain(TEST_CASE.password)
    } finally {
      await unauthorized.dispose()
    }
  })
})

test("Play Again API rejects a game that is not complete", async ({
  playwright,
}) => {
  const scenario = await createLevelTwoScenario(playwright)
  try {
    const response = await createRematch(scenario.aliceSession, scenario.gameId)
    expect(response.status()).toBe(409)
    expect(await gameRootKeys(scenario)).toHaveLength(1)
    const snapshot = await gameRead(scenario.roomSession, scenario.gameId)
    expect(snapshot.game.currentLevel).toBe(2)
    if ("completion" in snapshot.game) {
      throw new Error("Active game unexpectedly exposed completion")
    }
  } finally {
    await scenario.dispose()
  }
})
