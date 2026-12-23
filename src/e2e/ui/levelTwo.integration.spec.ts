import type { BrowserContext, Page } from "@playwright/test"
import { expect, test } from "@/e2e/resources/test"
import { E2E_BASE_URL, installE2EWorkerCookie } from "@/e2e/resources/api"
import { gameApiPaths } from "@/e2e/resources/gameApiPaths"
import { gameRead } from "@/e2e/resources/games"
import {
  assignLevelTwoRoles,
  createLevelTwoScenario,
  startLevelTwoRound,
  type LevelTwoScenario,
} from "@/e2e/resources/levelTwoTestHelpers"
import { TEST_FIXTURES } from "@/e2e/resources/fixtures"
import { redisKeys } from "@/game/api/redis/redisKeys"

async function installPlayerIdentity(
  page: Page,
  scenario: LevelTwoScenario,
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

async function openLevelTwo(page: Page, gameId: string) {
  const url = new URL(`/play/game/${encodeURIComponent(gameId)}`, E2E_BASE_URL)
  url.searchParams.set("password", TEST_FIXTURES.game.password)
  await page.goto(url.toString())
}

async function waitForRoleCardReady(page: Page) {
  await expect(
    page.getByRole("heading", { name: "Christmas Tree Decoration" })
  ).toBeVisible()
  await expect(page.getByText("Loading game images...").first()).toBeHidden()
}

test.describe("Level Two UI", () => {
  let scenario: LevelTwoScenario

  test.beforeEach(async ({ page, playwright }) => {
    scenario = await createLevelTwoScenario(playwright)
    await installPlayerIdentity(page, scenario, "alice")
    await openLevelTwo(page, scenario.gameId)
  })

  test.afterEach(async () => {
    await scenario?.dispose()
  })

  test.describe("when selecting roles", () => {
    test("allows a player to select and switch roles", async ({ page }) => {
      await waitForRoleCardReady(page)

      const planterCard = page
        .getByRole("heading", { name: "Planter", exact: true })
        .locator("xpath=ancestor::article")

      const selectRoleResponse = page.waitForResponse(
        (response) =>
          response.request().method() === "POST" &&
          response.url().endsWith("/levels/2/role")
      )
      await planterCard.getByRole("button", { name: "Select Role" }).click()
      expect((await selectRoleResponse).status()).toBe(200)
      await expect(planterCard.getByText("Selected by You")).toBeVisible()

      const switchRoleResponse = page.waitForResponse(
        (response) =>
          response.request().method() === "POST" &&
          response.url().endsWith("/levels/2/role")
      )
      await planterCard.getByRole("button", { name: "Switch Role" }).click()
      expect((await switchRoleResponse).status()).toBe(200)
      await expect(
        page
          .getByRole("heading", { name: "Decorator", exact: true })
          .locator("xpath=ancestor::article")
          .getByText("Selected by You")
      ).toBeVisible()
    })
  })

  test.describe("when both players ready", () => {
    let bobContext: BrowserContext
    let bobPage: Page

    test.beforeEach(async ({ browser, page }) => {
      await waitForRoleCardReady(page)
      await assignLevelTwoRoles(scenario)

      bobContext = await browser.newContext()
      await installE2EWorkerCookie(bobContext)
      bobPage = await bobContext.newPage()
      await installPlayerIdentity(bobPage, scenario, "bob")
      await openLevelTwo(bobPage, scenario.gameId)

      await page.getByRole("button", { name: "Ready", exact: true }).click()
      await scenario.bobSession.post(
        gameApiPaths.levelTwoReady(scenario.gameId)
      )
    })

    test.afterEach(async () => {
      await bobContext?.close()
    })

    test("shows the countdown on both clients", async ({ page }) => {
      await expect(
        page.getByText("Game starts in", { exact: true })
      ).toBeVisible()
      await expect(
        bobPage.getByText("Game starts in", { exact: true })
      ).toBeVisible()
    })
  })

  test.describe("while gameplay is active", () => {
    test.beforeEach(async () => {
      await startLevelTwoRound(scenario)
    })

    test("shows Planter controls and enables Plant after moving right", async ({
      page,
    }) => {
      await scenario.redis.hset(
        redisKeys.levelTwoTeam(scenario.gameId, scenario.teamId),
        "treePositionX",
        "10",
        "treeLastUpdatedAt",
        new Date().toISOString()
      )
      await openLevelTwo(page, scenario.gameId)

      await expect(
        page.getByRole("button", { name: "Move Left" })
      ).toBeVisible()
      await expect(
        page.getByRole("button", { name: "Move Right" })
      ).toBeVisible()

      const plant = page.getByRole("button", { name: "Plant", exact: true })
      await expect(plant).toBeDisabled()

      const moveResponse = page.waitForResponse(
        (response) =>
          response.request().method() === "POST" &&
          response.url().endsWith("/levels/2/planter")
      )
      await page.getByRole("button", { name: "Move Right" }).click()
      expect((await moveResponse).status()).toBe(200)
      await expect
        .poll(async () => {
          const state = await gameRead(scenario.roomSession, scenario.gameId)
          return state.levels[2]?.teamsById[scenario.teamId]?.tree.positionX
        })
        .toBe(20)

      await expect(plant).toBeEnabled({ timeout: 5_000 })

      const stateAfterMove = await gameRead(
        scenario.roomSession,
        scenario.gameId
      )
      expect(
        stateAfterMove.levels[2]?.teamsById[scenario.teamId]?.tree.positionX
      ).toBe(20)
    })

    test("Plant releases at the planted deadline and movement is enabled", async ({
      page,
    }) => {
      await scenario.redis.hset(
        redisKeys.levelTwoTeam(scenario.gameId, scenario.teamId),
        "treePositionX",
        "50",
        "treeLastUpdatedAt",
        new Date().toISOString()
      )
      await openLevelTwo(page, scenario.gameId)

      const plant = page.getByRole("button", { name: "Plant", exact: true })
      await expect(plant).toBeEnabled({ timeout: 5_000 })
      const plantResponse = page.waitForResponse(
        (response) =>
          response.request().method() === "POST" &&
          response.url().endsWith("/levels/2/planter")
      )
      await plant.click()
      expect((await plantResponse).status()).toBe(200)

      await expect(
        page.getByRole("button", { name: /\d+\.\ds|Plant/ })
      ).toContainText(/\d+\.\ds/)
      await expect(
        page.getByRole("button", { name: "Move Left" })
      ).toBeDisabled()

      await scenario.redis.hset(
        redisKeys.levelTwoTeam(scenario.gameId, scenario.teamId),
        "treePlantReadyAt",
        new Date(Date.now() - 1_000).toISOString()
      )
      await page.reload()

      await expect(page.getByText(/Tree planted —/)).toBeVisible()
      await expect(
        page.getByRole("button", { name: "Move Left" })
      ).toBeEnabled()
      await expect(
        page.getByRole("button", { name: "Move Right" })
      ).toBeEnabled()
    })

    test("tackle expiry releases movement controls", async ({ page }) => {
      await scenario.redis.hset(
        redisKeys.levelTwoTeam(scenario.gameId, scenario.teamId),
        "treeMode",
        "tackled",
        "treeTackledUntil",
        new Date(Date.now() + 30_000).toISOString(),
        "treePositionX",
        "0",
        "dogStatus",
        "retreating",
        "dogPositionX",
        "50"
      )

      await openLevelTwo(page, scenario.gameId)
      await expect(
        page.getByRole("button", { name: "Move Left" })
      ).toBeDisabled()

      await scenario.redis.hset(
        redisKeys.levelTwoTeam(scenario.gameId, scenario.teamId),
        "treeTackledUntil",
        new Date(Date.now() - 1_000).toISOString()
      )
      const reconcile = await scenario.aliceSession.post(
        gameApiPaths.levelTwoPlanter(scenario.gameId),
        { data: { action: "move_right" } }
      )
      expect(reconcile.status()).toBe(200)

      await expect(
        page.getByRole("button", { name: "Move Left" })
      ).toBeEnabled()

      const state = await gameRead(scenario.roomSession, scenario.gameId)
      expect(state.levels[2]?.teamsById[scenario.teamId]?.tree.mode).toBe(
        "moving_right"
      )
    })

    test("shows Decorator drop controls", async ({ browser }) => {
      const bobContext = await browser.newContext()
      await installE2EWorkerCookie(bobContext)
      const bobPage = await bobContext.newPage()
      await installPlayerIdentity(bobPage, scenario, "bob")
      await openLevelTwo(bobPage, scenario.gameId)

      await expect(
        bobPage.getByRole("button", { name: "Drop Standard" })
      ).toBeVisible()
      await expect(
        bobPage.getByRole("button", { name: "Drop Expensive" })
      ).toBeVisible()

      await bobPage.getByRole("button", { name: "Drop Standard" }).click()
      await expect(
        bobPage.getByRole("button", { name: "Drop Standard" })
      ).toBeVisible()

      await bobContext.close()
    })

    test("shows the combined tackled sprite and hides the separate dog", async ({
      page,
    }) => {
      await scenario.redis.hset(
        redisKeys.levelTwoTeam(scenario.gameId, scenario.teamId),
        "treeMode",
        "tackled",
        "treeTackledUntil",
        new Date(Date.now() + 15_000).toISOString(),
        "hungOrnaments",
        JSON.stringify([
          {
            id: "hung-1",
            kind: "standard",
            offsetX: 20,
            offsetY: 0,
            points: 10,
            hungAt: new Date().toISOString(),
          },
        ]),
        "dogStatus",
        "retreating",
        "dogPositionX",
        "50"
      )

      await openLevelTwo(page, scenario.gameId)
      await expect(
        page.getByRole("img", {
          name: "Christmas tree being tackled by the dog",
        })
      ).toBeVisible()
      await expect(
        page.getByRole("img", { name: "Running dog chasing the tree" })
      ).toBeHidden()
    })
  })

  test.describe("at round completion", () => {
    test.beforeEach(async () => {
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
    })

    test("shows the Level Two recap and continue action", async ({ page }) => {
      await openLevelTwo(page, scenario.gameId)

      await expect(
        page.getByRole("heading", { name: "Tree Decorating Recap" })
      ).toBeVisible()
      await expect(
        page.getByRole("button", { name: "Continue to Final Scores" })
      ).toBeVisible()
    })
  })
})
