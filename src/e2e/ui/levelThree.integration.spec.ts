import type { Page } from "@playwright/test"
import { expect, test } from "@/e2e/resources/test"
import { E2E_BASE_URL } from "@/e2e/resources/api"
import { gameApiPaths } from "@/e2e/resources/gameApiPaths"
import { gameRead } from "@/e2e/resources/games"
import { TEST_FIXTURES } from "@/e2e/resources/fixtures"
import {
  assignLevelTwoRoles,
  createLevelTwoScenario,
  startLevelTwoRound,
  type LevelTwoScenario,
} from "@/e2e/resources/levelTwoTestHelpers"
import { redisKeys } from "@/game/api/redis/redisKeys"

async function installAliceIdentity(page: Page, scenario: LevelTwoScenario) {
  const storage = await scenario.aliceSession.storageState()
  const cookie = storage.cookies.find(
    (entry) => entry.name === `game_player_${scenario.gameId}`
  )
  if (!cookie) throw new Error("Expected the Alice player identity cookie")
  await page
    .context()
    .addCookies([{ name: cookie.name, value: cookie.value, url: E2E_BASE_URL }])
}

async function openGame(page: Page, gameId: string) {
  const url = new URL(`/play/game/${encodeURIComponent(gameId)}`, E2E_BASE_URL)
  url.searchParams.set("password", TEST_FIXTURES.game.password)
  await page.goto(url.toString())
}

async function acknowledgeFinalScores(page: Page, scenario: LevelTwoScenario) {
  const aliceResponse = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" &&
      new URL(response.url()).pathname ===
        gameApiPaths.levelTwoDone(scenario.gameId)
  )
  await page.getByRole("button", { name: "Continue to Final Scores" }).click()
  await aliceResponse
  await scenario.bobSession.post(gameApiPaths.levelTwoDone(scenario.gameId))
}

test.describe("Level Three Game Over UI", () => {
  let scenario: LevelTwoScenario

  test.beforeEach(async ({ page, playwright }) => {
    scenario = await createLevelTwoScenario(playwright)
    await assignLevelTwoRoles(scenario)
    await startLevelTwoRound(scenario)

    const now = Date.now()
    await scenario.redis.hset(
      redisKeys.levelTwo(scenario.gameId),
      "roundStatus",
      "level_complete",
      "roundStartedAt",
      new Date(now - 120_000).toISOString(),
      "roundEndsAt",
      new Date(now).toISOString(),
      "completedAt",
      new Date(now).toISOString()
    )
    await gameRead(scenario.roomSession, scenario.gameId)

    await installAliceIdentity(page, scenario)
    await openGame(page, scenario.gameId)
  })

  test.afterEach(async () => {
    await scenario?.dispose()
  })

  test("routes from Level Two recap to Game Over and keeps chat available", async ({
    page,
  }) => {
    await expect(
      page.getByRole("heading", { name: "Tree Decorating Recap" })
    ).toBeVisible()
    await acknowledgeFinalScores(page, scenario)

    await expect(
      page.getByRole("heading", { name: "Game Over", level: 1 })
    ).toBeVisible()
    await expect(
      page.getByRole("tab", { name: "Team Scores", exact: true })
    ).toBeVisible()
    await expect(
      page.getByRole("tab", { name: "Card Delivery", exact: true })
    ).toBeVisible()
    await expect(
      page.getByRole("tab", { name: "Bonus Card Delivery", exact: true })
    ).toBeVisible()
    await expect(page.getByRole("textbox", { name: "Message" })).toBeVisible()
    await expect(
      page.getByRole("button", { name: "Send message" })
    ).toBeVisible()
  })

  test("reveals cards by keyboard and supports Reveal All and Hide All", async ({
    page,
  }) => {
    await acknowledgeFinalScores(page, scenario)

    await page.getByRole("tab", { name: "Card Delivery", exact: true }).click()
    const firstCard = page.getByRole("button", {
      name: "Reveal recipient for hint: card-alice",
    })
    await firstCard.focus()
    await firstCard.press("Enter")

    await expect(
      page.getByRole("button", { name: "Hide recipient for Alice" })
    ).toBeVisible()

    await page.getByRole("button", { name: "Reveal All" }).click()
    await expect(
      page.getByRole("button", { name: "Hide recipient for Bob" })
    ).toBeVisible()

    await page.getByRole("button", { name: "Hide All" }).click()
    await expect(
      page.getByRole("button", {
        name: "Reveal recipient for hint: card-alice",
      })
    ).toBeVisible()
  })

  test("reveals the bonus winner and excludes unassigned players", async ({
    page,
  }) => {
    await acknowledgeFinalScores(page, scenario)

    await page
      .getByRole("tab", { name: "Bonus Card Delivery", exact: true })
      .click()
    await page.getByRole("button", { name: /Reveal winning team/ }).click()

    await expect(page.getByText("Test bonus card").first()).toBeVisible()
    await expect(page.getByText("Winning team")).toBeVisible()
    await expect(page.getByText("Alice").last()).toBeVisible()
    await expect(page.getByText("Bob").last()).toBeVisible()
    await expect(page.getByText("Unassigned")).toHaveCount(0)
  })
})
