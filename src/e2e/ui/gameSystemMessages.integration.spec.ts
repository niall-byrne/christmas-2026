import { expect, test } from "@/e2e/resources/test"
import type { Page } from "@playwright/test"
import {
  createPlayerApiContext,
  type PlaywrightTestHost,
} from "@/e2e/resources/api"
import { gameApiPaths } from "@/e2e/resources/gameApiPaths"
import { createLobbyTestHelpers } from "@/e2e/resources/lobbyTestHelpers"
import {
  claimAlice,
  createLobbyGame,
  openLobby,
  TEST_LOBBY,
} from "@/e2e/resources/lobbyUiTestHelpers"
import { LobbyPage } from "@/e2e/resources/lobbyPage"
import { playerClaim } from "@/e2e/resources/players"
import { waitForGameStateSubscribers } from "@/e2e/resources/redis"
import { teamCreate } from "@/e2e/resources/teams"

test.describe("Game system message UI", () => {
  const lobby = createLobbyTestHelpers()

  const TEST_FIXTURES = {
    bobName: "Bob",
    teamName: "Reindeer",
  } as const

  let gameId: string
  let roomSession: Awaited<ReturnType<typeof createLobbyGame>>["roomSession"]
  let ui: LobbyPage
  let page: Page

  test.beforeEach(async ({ page: currentPage, playwright }) => {
    page = currentPage
    const fixture = await createLobbyGame(playwright, lobby, TEST_LOBBY)
    gameId = fixture.gameId
    roomSession = fixture.roomSession
    ui = new LobbyPage(page)
    await openLobby(ui, gameId)
    await waitForGameStateSubscribers(gameId)
  })

  test.afterEach(async () => lobby.dispose())

  test.describe("when the current player claims a name", () => {
    test.beforeEach(async () => {
      await claimAlice(ui)
    })

    test("shows the name-claimed game-update toast", async () => {
      await expectGameUpdateToast(page, "Alice claimed a name.")
    })
  })

  test.describe("when another player claims a name", () => {
    test.beforeEach(async ({ playwright }) => {
      await claimAlice(ui)
      await dismissGameUpdateToast(page, "Alice claimed a name.")
      await claimBob(playwright)
    })

    test("shows the other player's name-claimed game-update toast", async () => {
      await expectGameUpdateToast(page, "Bob claimed a name.")
    })
  })

  test.describe("when another player creates a team", () => {
    test.beforeEach(async ({ playwright }) => {
      await claimAlice(ui)
      await dismissGameUpdateToast(page, "Alice claimed a name.")
      const bobSession = await claimBob(playwright)
      await dismissGameUpdateToast(page, "Bob claimed a name.")
      await teamCreate(bobSession, gameId)
    })

    test("shows a game-update toast with the team creation and creator joining", async () => {
      await expect(ui.teamCard(TEST_FIXTURES.teamName)).toBeVisible()
      await expectGameUpdateToast(
        page,
        `Team ${TEST_FIXTURES.teamName} was created. Bob joined ${TEST_FIXTURES.teamName}.`
      )
    })
  })

  test.describe("when the current player joins another player's team", () => {
    test.beforeEach(async ({ playwright }) => {
      await addBobToAliceTeam(playwright)
    })

    test("shows a game-update toast when the current player joins", async () => {
      await expectGameUpdateToast(
        page,
        `Alice joined ${TEST_FIXTURES.teamName}.`
      )
    })
  })

  test.describe("when another player becomes ready", () => {
    test.beforeEach(async ({ playwright }) => {
      const bobSession = await addBobToAliceTeam(playwright)
      await dismissGameUpdateToast(
        page,
        `Alice joined ${TEST_FIXTURES.teamName}.`
      )
      const readyResponse = await bobSession.post(gameApiPaths.ready(gameId))
      expect(readyResponse.status()).toBe(200)
    })

    test("shows a game-update toast for the player's readiness change", async () => {
      await expectGameUpdateToast(page, "Bob is ready.")
    })
  })

  async function claimBob(playwright: PlaywrightTestHost) {
    const bobSession = lobby.track(
      await createPlayerApiContext(playwright, roomSession)
    )
    await playerClaim(bobSession, gameId, TEST_FIXTURES.bobName)
    await expectGameUpdateToast(page, "Bob claimed a name.")
    return bobSession
  }

  async function addBobToAliceTeam(playwright: PlaywrightTestHost) {
    await claimAlice(ui)
    await dismissGameUpdateToast(page, "Alice claimed a name.")
    const bobSession = await claimBob(playwright)
    await dismissGameUpdateToast(page, "Bob claimed a name.")
    await teamCreate(bobSession, gameId)
    await expect(ui.teamCard(TEST_FIXTURES.teamName)).toBeVisible()
    await dismissGameUpdateToast(
      page,
      `Team ${TEST_FIXTURES.teamName} was created. Bob joined ${TEST_FIXTURES.teamName}.`
    )
    await ui.joinTeamButton(TEST_FIXTURES.teamName).click()
    await expect(ui.teamCard(TEST_FIXTURES.teamName)).toContainText(
      "Alice (You)"
    )
    await expectGameUpdateToast(page, `Alice joined ${TEST_FIXTURES.teamName}.`)
    return bobSession
  }
})

async function expectGameUpdateToast(page: Page, text: string) {
  const toast = page
    .getByRole("complementary", { name: "Game messages" })
    .locator(".game-message-toast")
    .filter({ hasText: text })

  await expect(toast).toBeVisible()
  await expect(toast.getByText("Game update", { exact: true })).toBeVisible()
}

async function dismissGameUpdateToast(page: Page, text: string) {
  const toast = page
    .getByRole("complementary", { name: "Game messages" })
    .locator(".game-message-toast")
    .filter({ hasText: text })

  await expect(toast).toBeVisible()
  await toast
    .getByRole("button", { name: "Dismiss message from Game update" })
    .click()
  await expect(toast).toHaveCount(0)
}
