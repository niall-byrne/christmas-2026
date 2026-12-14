import { expect, test } from "@/e2e/resources/test"
import type { Page } from "@playwright/test"
import { createLevelOneScenario } from "@/e2e/resources/levelOneTestHelpers"
import { TEST_FIXTURES } from "@/e2e/resources/fixtures"
import { gameRead } from "@/e2e/resources/games"
import { gameApiPaths } from "@/e2e/resources/gameApiPaths"
import { readFileSync } from "node:fs"
import { E2E_BASE_URL } from "@/e2e/resources/api"
import { createTestRedisClient } from "@/e2e/resources/redis"
import { redisKeys } from "@/game/api/redis/redisKeys"

async function installAliceIdentity(
  page: Page,
  scenario: Awaited<ReturnType<typeof createLevelOneScenario>>
) {
  const storage = await scenario.aliceSession.storageState()
  const cookie = storage.cookies.find(
    (entry) => entry.name === `game_player_${scenario.gameId}`
  )
  if (!cookie) throw new Error("Expected the Alice player identity cookie")
  await page
    .context()
    .addCookies([{ name: cookie.name, value: cookie.value, url: E2E_BASE_URL }])
}

test.describe("Level One UI", () => {
  let scenario: Awaited<ReturnType<typeof createLevelOneScenario>>

  test.beforeEach(async ({ page, playwright }) => {
    scenario = await createLevelOneScenario(playwright)
    await installAliceIdentity(page, scenario)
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

    test("shows Wait, I need more time after reconciliation", async ({
      page,
    }) => {
      await expect(
        page.getByRole("button", {
          name: "Wait, I need more time",
          exact: true,
        })
      ).toBeVisible()
    })
  })

  test.describe("when both players start and Alice draws", () => {
    test.beforeEach(async ({ page }) => {
      await page.getByRole("button", { name: "Ready", exact: true }).click()
      await scenario.bobSession.post(
        gameApiPaths.levelOneReady(scenario.gameId)
      )
      await page
        .getByRole("button", { name: "Draw next lyric", exact: true })
        .click()
      await expect(
        page.getByRole("textbox", { name: "Your answer" })
      ).toBeVisible()
    })

    test.describe("after an incorrect answer", () => {
      test.beforeEach(async ({ page }) => {
        await page
          .getByRole("textbox", { name: "Your answer" })
          .fill("definitely wrong")
        await page.getByRole("button", { name: "Answer", exact: true }).click()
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
        await expect(page.getByRole("status")).toContainText("points awarded")
      })
    })

    test.describe("after opening pass confirmation", () => {
      test.beforeEach(async ({ page }) => {
        await installAliceIdentity(page, scenario)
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
        await installAliceIdentity(page, scenario)
        await page.getByRole("button", { name: "Pass", exact: true }).click()
        await page
          .getByRole("button", { name: "Pass lyric", exact: true })
          .click()
      })

      test("returns to the draw-next-lyric state", async ({ page }) => {
        await expect(
          page.getByRole("button", { name: "Draw next lyric", exact: true })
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
      await page
        .getByRole("button", { name: "Draw next lyric", exact: true })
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

      await installAliceIdentity(page, scenario)
      await page.reload()
    })

    test("shows recap and Done advances the level", async ({ page }) => {
      await expect(
        page.getByRole("heading", { name: "Level 1 recap", exact: true })
      ).toBeVisible()
      await installAliceIdentity(page, scenario)
      await page.getByRole("button", { name: "Done", exact: true }).click()
      await expect(
        page.getByRole("heading", { name: "Game already started", exact: true })
      ).toBeVisible()
    })
  })
})
