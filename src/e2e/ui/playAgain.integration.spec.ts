import type { Page, Route } from "@playwright/test"
import { expect, test } from "@/e2e/resources/test"
import { E2E_BASE_URL, installE2EWorkerCookie } from "@/e2e/resources/api"
import { TEST_FIXTURES } from "@/e2e/resources/fixtures"
import { gameApiPaths } from "@/e2e/resources/gameApiPaths"
import { gameRead } from "@/e2e/resources/games"
import {
  createCompletedGameScenario,
  type LevelTwoScenario,
} from "@/e2e/resources/levelTwoTestHelpers"
import { waitForGameStateSubscribers } from "@/e2e/resources/redis"

const TEST_CASE = {
  password: "Rudolph & Sleigh",
  apiError: "Could not create the rematch.",
} as const

type CompletedScenario = Awaited<ReturnType<typeof createCompletedGameScenario>>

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

async function openGame(page: Page, gameId: string) {
  const url = new URL(`/play/game/${encodeURIComponent(gameId)}`, E2E_BASE_URL)
  url.searchParams.set("password", TEST_FIXTURES.game.password)
  await page.goto(url.toString())
  await expect(
    page.getByRole("heading", { name: "Game Over", level: 1 })
  ).toBeVisible()
}

async function submitRematch(page: Page, password = TEST_CASE.password) {
  await page.getByRole("button", { name: "Play Again" }).click()
  await page.getByLabel("New room password").fill(password)
  await page.getByRole("button", { name: "Create New Game" }).click()
}

async function rematchGameId(scenario: CompletedScenario) {
  let gameId = ""
  await expect
    .poll(
      async () => {
        const snapshot = await gameRead(scenario.roomSession, scenario.gameId)
        gameId =
          snapshot.game.currentLevel === 3
            ? (snapshot.game.completion.rematch?.gameId ?? "")
            : ""
        return gameId
      },
      { timeout: 15_000 }
    )
    .not.toBe("")
  return gameId
}

async function confirmRematch(page: Page) {
  await expect(
    page.getByRole("dialog", { name: "A new game is ready" })
  ).toBeVisible()
  await page.getByRole("button", { name: "Join new game" }).click()
}

async function expectRematchLobby(page: Page, gameId: string) {
  await expect
    .poll(() => new URL(page.url()).pathname, { timeout: 15_000 })
    .toBe(`/play/game/${gameId}`)
  await expect(
    page.getByRole("heading", { name: "Claim a name" })
  ).toBeVisible()
  await expect
    .poll(() => new URL(page.url()).searchParams.has("password"))
    .toBe(false)
}

test.describe("Play Again UI", () => {
  let scenario: CompletedScenario

  test.beforeEach(async ({ page, playwright }) => {
    scenario = await createCompletedGameScenario(playwright)
    await installPlayerIdentity(page, scenario, "alice")
    await openGame(page, scenario.gameId)
  })

  test.afterEach(async () => {
    await scenario?.dispose()
  })

  test("creates a rematch and redirects the initiating player", async ({
    page,
  }) => {
    const responsePromise = page.waitForResponse(
      (response) =>
        response.request().method() === "POST" &&
        response.url().endsWith("/rematch")
    )

    await submitRematch(page)
    const response = await responsePromise
    expect(response.status()).toBe(201)
    const gameId = await rematchGameId(scenario)
    await confirmRematch(page)

    await expectRematchLobby(page, gameId)
  })

  test("redirects a second connected player to the same lobby", async ({
    browser,
    page,
  }) => {
    const bobContext = await browser.newContext()
    await installE2EWorkerCookie(bobContext)
    const bobPage = await bobContext.newPage()
    let aliceRematchNavigations = 0
    let bobRematchNavigations = 0

    try {
      await installPlayerIdentity(bobPage, scenario, "bob")
      await openGame(bobPage, scenario.gameId)
      await waitForGameStateSubscribers(scenario.gameId, 2)

      const isRematchNavigation = (url: string) => {
        const parsed = new URL(url)
        return (
          parsed.searchParams.has("password") &&
          parsed.pathname !== `/play/game/${scenario.gameId}`
        )
      }
      page.on("request", (request) => {
        if (
          request.isNavigationRequest() &&
          isRematchNavigation(request.url())
        ) {
          aliceRematchNavigations += 1
        }
      })
      bobPage.on("request", (request) => {
        if (
          request.isNavigationRequest() &&
          isRematchNavigation(request.url())
        ) {
          bobRematchNavigations += 1
        }
      })

      await submitRematch(page)
      const gameId = await rematchGameId(scenario)
      await Promise.all([confirmRematch(page), confirmRematch(bobPage)])

      await Promise.all([
        expectRematchLobby(page, gameId),
        expectRematchLobby(bobPage, gameId),
      ])
      expect(aliceRematchNavigations).toBe(1)
      expect(bobRematchNavigations).toBe(1)
    } finally {
      await bobContext.close()
    }
  })

  test("redirects a reconnecting player from the persisted snapshot", async ({
    browser,
  }) => {
    const createResponse = await scenario.aliceSession.post(
      gameApiPaths.rematch(scenario.gameId),
      { data: { password: TEST_CASE.password } }
    )
    expect(createResponse.status()).toBe(201)
    const { gameId } = (await createResponse.json()) as { gameId: string }

    const context = await browser.newContext()
    await installE2EWorkerCookie(context)
    const page = await context.newPage()
    try {
      await installPlayerIdentity(page, scenario, "bob")
      const oldGameUrl = new URL(`/play/game/${scenario.gameId}`, E2E_BASE_URL)
      oldGameUrl.searchParams.set("password", TEST_FIXTURES.game.password)
      await page.goto(oldGameUrl.toString())
      await confirmRematch(page)
      await expectRematchLobby(page, gameId)
    } finally {
      await context.close()
    }
  })

  test("reopens the rematch confirmation after a second player retries", async ({
    page,
  }) => {
    await submitRematch(page)
    await rematchGameId(scenario)
    await page.getByRole("button", { name: "Cancel" }).click()

    const retryResponse = await scenario.bobSession.post(
      gameApiPaths.rematch(scenario.gameId),
      { data: { password: TEST_CASE.password } }
    )
    expect(retryResponse.status()).toBe(201)

    await expect(
      page.getByRole("dialog", { name: "A new game is ready" })
    ).toBeVisible()
  })

  test.describe("when the password is blank", () => {
    test("disables submission without sending a request", async ({ page }) => {
      let requests = 0
      page.on("request", (request) => {
        if (request.method() === "POST" && request.url().endsWith("/rematch")) {
          requests += 1
        }
      })

      await page.getByRole("button", { name: "Play Again" }).click()
      await expect(
        page.getByRole("button", { name: "Create New Game" })
      ).toBeDisabled()
      expect(requests).toBe(0)
      await expect(
        page.getByRole("dialog", { name: "Play Again" })
      ).toBeVisible()
    })
  })

  test.describe("when the password is at the maximum length", () => {
    test("enforces 128 characters and submits that full boundary", async ({
      page,
    }) => {
      const password = "a".repeat(128)
      const requestPromise = page.waitForRequest(
        (request) =>
          request.method() === "POST" && request.url().endsWith("/rematch")
      )
      await page.getByRole("button", { name: "Play Again" }).click()
      const input = page.getByLabel("New room password")
      await input.fill(`${password}extra`)
      await expect(input).toHaveValue(password)
      await page.getByRole("button", { name: "Create New Game" }).click()

      expect((await requestPromise).postDataJSON()).toEqual({ password })
    })
  })

  const failureScenarios = [
    {
      label: "the network request fails",
      expectedError: "Failed to fetch",
      handler: (route: Route) => route.abort("failed"),
    },
    {
      label: "the API rejects the request",
      expectedError: TEST_CASE.apiError,
      handler: (route: Route) =>
        route.fulfill({
          status: 503,
          contentType: "application/json",
          body: JSON.stringify({ message: TEST_CASE.apiError }),
        }),
    },
    {
      label: "the success response is malformed JSON",
      expectedError: "The game was created, but its response was invalid.",
      handler: (route: Route) =>
        route.fulfill({
          status: 201,
          contentType: "application/json",
          body: "not-json",
        }),
    },
    {
      label: "the success response is missing a game ID",
      expectedError: "The game was created, but its ID was invalid.",
      handler: (route: Route) =>
        route.fulfill({
          status: 201,
          contentType: "application/json",
          body: JSON.stringify({}),
        }),
    },
    {
      label: "the success response has an invalid game ID",
      expectedError: "The game was created, but its ID was invalid.",
      handler: (route: Route) =>
        route.fulfill({
          status: 201,
          contentType: "application/json",
          body: JSON.stringify({ gameId: "invalid" }),
        }),
    },
  ] as const

  for (const failure of failureScenarios) {
    test.describe(`when ${failure.label}`, () => {
      test("keeps the original screen usable and enables retry", async ({
        page,
      }) => {
        await page.route("**/rematch", failure.handler)
        const originalUrl = page.url()
        await submitRematch(page)

        await expect(page.getByRole("dialog").getByRole("alert")).toHaveText(
          failure.expectedError
        )
        await expect(
          page.getByRole("dialog", { name: "Play Again" })
        ).toBeVisible()
        await expect(
          page.getByRole("heading", { name: "Game Over", level: 1 })
        ).toBeVisible()
        await expect(page).toHaveURL(originalUrl)
        await expect(
          page.getByRole("button", { name: "Create New Game" })
        ).toBeEnabled()
      })
    })
  }

  test("traps focus, supports keyboard close, and restores focus", async ({
    page,
  }) => {
    const playAgain = page.getByRole("button", { name: "Play Again" })
    await page.getByRole("button", { name: "Toggle large text mode" }).click()
    await expect(page.locator("html")).toHaveClass(/accessibility-large/)
    await playAgain.click()
    const dialog = page.getByRole("dialog", { name: "Play Again" })
    const password = page.getByLabel("New room password")
    const cancel = page.getByRole("button", { name: "Cancel" })

    await expect(dialog).toBeVisible()
    await expect(dialog).toHaveClass(/bg-white.*dark:bg-zinc-950/)
    await expect(password).toBeFocused()
    await password.press("Shift+Tab")
    await expect(cancel).toBeFocused()
    await cancel.press("Tab")
    await expect(password).toBeFocused()
    await expect(
      page.getByRole("button", { name: "Create New Game" })
    ).toHaveClass(/min-h-12/)

    await page.keyboard.press("Escape")
    await expect(dialog).toBeHidden()
    await expect(playAgain).toBeFocused()

    await playAgain.click()
    await page.getByRole("button", { name: "Cancel" }).click()
    await expect(dialog).toBeHidden()
    await expect(playAgain).toBeFocused()
  })
})
