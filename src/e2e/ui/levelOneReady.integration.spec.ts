import { expect, test } from "@/e2e/resources/test"
import type { BrowserContext, Page } from "@playwright/test"
import { createLevelOneScenario } from "@/e2e/resources/levelOneTestHelpers"
import { TEST_FIXTURES } from "@/e2e/resources/fixtures"
import { gameRead } from "@/e2e/resources/games"
import { gameApiPaths } from "@/e2e/resources/gameApiPaths"
import { readFileSync } from "node:fs"
import { E2E_BASE_URL, installE2EWorkerCookie } from "@/e2e/resources/api"
import { createTestRedisClient } from "@/e2e/resources/redis"
import { redisKeys } from "@/game/api/redis/redisKeys"

async function installPlayerIdentity(
  page: Page,
  scenario: Awaited<ReturnType<typeof createLevelOneScenario>>,
  player: "alice" | "bob"
) {
  const session =
    player === "alice" ? scenario.aliceSession : scenario.bobSession
  const storage = await session.storageState()
  const cookie = storage.cookies.find(
    (entry) => entry.name === `game_player_${scenario.gameId}`
  )
  if (!cookie) throw new Error(`Expected the ${player} player identity cookie`)
  await page
    .context()
    .addCookies([{ name: cookie.name, value: cookie.value, url: E2E_BASE_URL }])
}

test.describe("Level One UI", () => {
  let scenario: Awaited<ReturnType<typeof createLevelOneScenario>>

  test.beforeEach(async ({ page, playwright }) => {
    scenario = await createLevelOneScenario(playwright)
    await installPlayerIdentity(page, scenario, "alice")
    const url = new URL(
      `/play/game/${encodeURIComponent(scenario.gameId)}`,
      E2E_BASE_URL
    )
    url.searchParams.set("password", TEST_FIXTURES.game.password)
    await page.goto(url.toString())
  })

  test.afterEach(async () => {
    await scenario?.dispose()
  })

  test.describe("when Alice confirms readiness", () => {
    test.beforeEach(async ({ page }) => {
      const readinessResponse = page.waitForResponse(
        (response) =>
          response.request().method() === "POST" &&
          response.url().endsWith("/levels/1/ready")
      )
      await page.getByRole("button", { name: "Ready", exact: true }).click()
      await readinessResponse
      await page.reload()
    })

    test("shows I'm not ready! after reconciliation", async ({ page }) => {
      await expect(
        page.getByRole("button", {
          name: "I'm not ready!",
          exact: true,
        })
      ).toBeVisible()
    })
  })

  test.describe("when both players start the countdown", () => {
    let bobContext: BrowserContext
    let bobPage: Page
    let aliceValue: number
    let bobValue: number

    test.beforeEach(async ({ page, browser }) => {
      await page.getByRole("button", { name: "Ready", exact: true }).click()

      bobContext = await browser.newContext()
      await installE2EWorkerCookie(bobContext)
      bobPage = await bobContext.newPage()
      await installPlayerIdentity(bobPage, scenario, "bob")
      const url = new URL(
        `/play/game/${encodeURIComponent(scenario.gameId)}`,
        E2E_BASE_URL
      )
      url.searchParams.set("password", TEST_FIXTURES.game.password)
      await bobPage.goto(url.toString())

      await scenario.bobSession.post(
        gameApiPaths.levelOneReady(scenario.gameId)
      )

      await expect(
        page.getByText("Game starts in", { exact: true })
      ).toBeVisible()
      await expect(
        bobPage.getByText("Game starts in", { exact: true })
      ).toBeVisible()

      const aliceValueText = await page
        .locator("p[aria-hidden='true']")
        .filter({ hasText: /^\d+$/ })
        .textContent()
      const bobValueText = await bobPage
        .locator("p[aria-hidden='true']")
        .filter({ hasText: /^\d+$/ })
        .textContent()
      aliceValue = Number(aliceValueText)
      bobValue = Number(bobValueText)
    })

    test.afterEach(async () => {
      await bobContext?.close()
    })

    test("shows the countdown on both clients", async () => {
      expect(aliceValue).toBeGreaterThanOrEqual(1)
      expect(bobValue).toBeGreaterThanOrEqual(1)
    })

    test("keeps countdown values within one second", async () => {
      expect(Math.abs(aliceValue - bobValue)).toBeLessThanOrEqual(1)
    })
  })

  test.describe("when both players start with prefetched lyrics", () => {
    test.beforeEach(async ({ page }) => {
      await page.getByRole("button", { name: "Ready", exact: true }).click()
      await scenario.bobSession.post(
        gameApiPaths.levelOneReady(scenario.gameId)
      )
      const redis = createTestRedisClient()
      const now = Date.now()
      await redis.hset(
        redisKeys.levelOne(scenario.gameId),
        "roundStartedAt",
        new Date(now - 16_000).toISOString(),
        "roundEndsAt",
        new Date(now - 1_000).toISOString()
      )
      await redis.quit()
      await page.reload()
      await expect(
        page.getByRole("textbox", { name: "Your answer" })
      ).toBeVisible()
    })

    test.describe("after an incorrect answer", () => {
      test.beforeEach(async ({ page }) => {
        await page
          .getByRole("textbox", { name: "Your answer" })
          .fill("definitely wrong")
        const answerResponse = page.waitForResponse(
          (response) =>
            response.request().method() === "POST" &&
            response.url().endsWith("/levels/1/answer")
        )
        await page.getByRole("button", { name: "Answer", exact: true }).click()
        expect((await answerResponse).status()).toBe(200)
      })

      test("shows inline incorrect feedback", async ({ page }) => {
        await expect(
          page.getByText("Not quite. Try again.", { exact: true })
        ).toBeVisible()
      })
    })

    test.describe("after a correct answer", () => {
      test.beforeEach(async ({ page }) => {
        const state = await gameRead(scenario.roomSession, scenario.gameId)
        const active =
          state.levels[1]?.players[scenario.alicePlayerId]?.activeLyric
        if (!active) throw new Error("Expected an active lyric")
        const catalogueJson = JSON.parse(
          readFileSync(
            new URL(
              "../../game/api/levelOne/level-1-christmas-carols-phrases.json",
              import.meta.url
            ),
            "utf8"
          )
        ) as { lyrics: Array<{ id: string; answers: string[] }> }
        const lyric = catalogueJson.lyrics.find(
          (entry) => entry.id === active.id
        )
        if (!lyric) throw new Error(`Missing catalogue lyric ${active.id}`)
        await page
          .getByRole("textbox", { name: "Your answer" })
          .fill(lyric.answers[0])
        await page.getByRole("button", { name: "Answer", exact: true }).click()
      })

      test("shows correct award feedback", async ({ page }) => {
        await expect(
          page.getByRole("status").filter({ hasText: "points awarded" })
        ).toBeVisible()
      })
    })

    test.describe("after opening pass confirmation", () => {
      test.beforeEach(async ({ page }) => {
        await installPlayerIdentity(page, scenario, "alice")
        await page.getByRole("button", { name: "Pass", exact: true }).click()
      })

      test("shows the pass confirmation dialog", async ({ page }) => {
        await expect(
          page.getByRole("dialog", { name: "Pass this lyric?" })
        ).toBeVisible()
      })
    })

    test.describe("after confirming pass", () => {
      test.beforeEach(async ({ page }) => {
        await installPlayerIdentity(page, scenario, "alice")
        await page.getByRole("button", { name: "Pass", exact: true }).click()
        await page
          .getByRole("button", { name: "Pass lyric", exact: true })
          .click()
      })

      test("returns to the next prefetched lyric", async ({ page }) => {
        await expect(
          page.getByRole("textbox", { name: "Your answer", exact: true })
        ).toBeVisible()
      })
    })
  })

  test.describe("after the round deadline is reached", () => {
    test.setTimeout(30_000)

    test.beforeEach(async ({ page }) => {
      await page.getByRole("button", { name: "Ready", exact: true }).click()
      await scenario.bobSession.post(
        gameApiPaths.levelOneReady(scenario.gameId)
      )
      const countdownRedis = createTestRedisClient()
      const countdownNow = Date.now()
      await countdownRedis.hset(
        redisKeys.levelOne(scenario.gameId),
        "roundStartedAt",
        new Date(countdownNow - 16_000).toISOString(),
        "roundEndsAt",
        new Date(countdownNow - 1_000).toISOString()
      )
      await gameRead(scenario.roomSession, scenario.gameId)
      await countdownRedis.quit()
      await page
        .getByRole("textbox", { name: "Your answer", exact: true })
        .waitFor({ state: "visible" })

      const redis = createTestRedisClient()
      const now = Date.now()
      await redis.hset(
        redisKeys.levelOne(scenario.gameId),
        "roundStartedAt",
        new Date(now - 121_000).toISOString(),
        "roundEndsAt",
        new Date(now - 1_000).toISOString(),
        "completedAt",
        ""
      )
      await redis.quit()

      await installPlayerIdentity(page, scenario, "alice")
      await page.reload()
    })

    test("shows recap and Done advances the level", async ({ page }) => {
      await expect(
        page.getByRole("heading", { name: "Level 1 recap", exact: true })
      ).toBeVisible()
      await installPlayerIdentity(page, scenario, "alice")
      await page.getByRole("button", { name: "Done", exact: true }).click()
      await expect(
        page.getByRole("button", { name: "Waiting for all players..." })
      ).toBeVisible()
      await scenario.bobSession.post(gameApiPaths.levelOneDone(scenario.gameId))
      await expect(
        page.getByRole("heading", {
          name: "Level 2",
          exact: true,
        })
      ).toBeVisible()
    })
  })
})
