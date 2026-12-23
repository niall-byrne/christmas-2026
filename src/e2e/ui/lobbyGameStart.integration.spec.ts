import { expect, test } from "@/e2e/resources/test"
import { installE2EWorkerCookie } from "@/e2e/resources/api"
import { gameApiPaths } from "@/e2e/resources/gameApiPaths"
import { ApiErrorCode } from "@/contracts/game/api/data/error"
import type { GameReadResponse } from "@/contracts/game/api/data/game"
import type { Page } from "@playwright/test"
import { createLobbyTestHelpers } from "@/e2e/resources/lobbyTestHelpers"
import {
  claimAlice,
  createLobbyGame,
  openLobby,
  TEST_LOBBY,
} from "@/e2e/resources/lobbyUiTestHelpers"
import { LobbyPage } from "@/e2e/resources/lobbyPage"
import { gameRead } from "@/e2e/resources/games"
import { playerClaim } from "@/e2e/resources/players"
import { teamCreate } from "@/e2e/resources/teams"

async function prepareConsensusLobby(
  page: Page,
  playwright: Parameters<typeof createLobbyGame>[0],
  lobby: ReturnType<typeof createLobbyTestHelpers>,
  interruptEventStream = false
) {
  const fixture = await createLobbyGame(playwright, lobby, TEST_LOBBY)
  const playerSessions = await lobby.createPlayerSessions(
    playwright,
    fixture.roomSession,
    3
  )
  const [bobSession, caraSession, danSession] = playerSessions
  if (!bobSession || !caraSession || !danSession)
    throw new Error("Could not create the lobby test players")

  const north = await teamCreate(fixture.roomSession, fixture.gameId)
  const south = await teamCreate(fixture.roomSession, fixture.gameId)
  await Promise.all([
    playerClaim(bobSession, fixture.gameId, "Bob"),
    playerClaim(caraSession, fixture.gameId, "Cara"),
    playerClaim(danSession, fixture.gameId, "Dan"),
  ])
  await Promise.all([
    bobSession.post(gameApiPaths.teamPlayers(fixture.gameId, north.teamId)),
    caraSession.post(gameApiPaths.teamPlayers(fixture.gameId, south.teamId)),
    danSession.post(gameApiPaths.teamPlayers(fixture.gameId, south.teamId)),
  ])
  await Promise.all(
    playerSessions.map((session) =>
      session.post(gameApiPaths.ready(fixture.gameId))
    )
  )

  const snapshot = (await gameRead(
    fixture.roomSession,
    fixture.gameId
  )) as GameReadResponse
  expect(snapshot.players.every((player) => player.teamId !== null)).toBe(true)
  expect(
    snapshot.players.every(
      (player) => snapshot.lobby.readinessByPlayerId[player.playerId]
    )
  ).toBe(true)

  if (interruptEventStream) {
    await page.route(`**/api/v1/games/${fixture.gameId}/events`, (route) =>
      route.abort()
    )
    await page.clock.install()
  }

  const ui = new LobbyPage(page)
  await openLobby(ui, fixture.gameId)
  await claimAlice(ui)
  await expect(ui.joinTeamButton("Reindeer")).toBeEnabled()
  await ui.joinTeamButton("Reindeer").click()
  await expect(ui.teamCard("Reindeer")).toContainText("Alice (You)")
  await expect(ui.readinessButton).toBeEnabled()
  const completedSnapshot = (await gameRead(
    fixture.roomSession,
    fixture.gameId
  )) as GameReadResponse
  expect(
    completedSnapshot.players.every((player) => player.teamId !== null)
  ).toBe(true)
  expect(
    completedSnapshot.teams.every(
      (team) =>
        completedSnapshot.players.filter(
          (player) => player.teamId === team.teamId
        ).length === 2
    )
  ).toBe(true)

  return { fixture, playerSessions, ui }
}

test.describe("Lobby game start UI", () => {
  const lobby = createLobbyTestHelpers()

  test.afterEach(async () => lobby.dispose())

  test.describe("when the game starts", () => {
    let gameId: string
    let ui: LobbyPage

    test.beforeEach(async ({ page, playwright }) => {
      const preparedLobby = await prepareConsensusLobby(page, playwright, lobby)
      gameId = preparedLobby.fixture.gameId
      ui = preparedLobby.ui
      await page.clock.install()
      await ui.readinessButton.click()
      await expect(ui.countdownLabel).toBeVisible()
      await expect(ui.countdownValue).toContainText("15")
      await page.clock.fastForward(16_000)
      await expect(ui.levelOneInstructions).toBeVisible()
    })

    test("shows the game-start game-update toast", async ({ page }) => {
      const toast = page
        .getByRole("complementary", { name: "Game messages" })
        .locator(".game-message-toast")
        .filter({ hasText: "The game has started." })

      await expect(toast).toBeVisible()
      await expect(
        toast.getByText("Game update", { exact: true })
      ).toBeVisible()
    })

    test("shows Level One instructions to a participating player", async () => {
      await expect(ui.levelOneInstructions).toBeVisible()
    })

    test("shows the started-game notice to a newcomer opening the game", async ({
      page,
    }) => {
      await page.context().clearCookies()
      await installE2EWorkerCookie(page.context())
      await page.evaluate(() => localStorage.clear())
      await ui.goto(gameId, TEST_LOBBY.password)

      await expect(ui.gameStartedHeading).toBeVisible()
      await expect(
        page.getByText(/New players can no longer join\./)
      ).toBeVisible()
    })
  })

  test("shows a foreground countdown and starts the game after consensus", async ({
    page,
    playwright,
  }) => {
    const { ui } = await prepareConsensusLobby(page, playwright, lobby)
    await page.clock.install()
    await ui.readinessButton.click()
    await expect(ui.countdownLabel).toBeVisible()
    await expect(ui.countdownValue).toContainText("15")
    const countdownDialog = ui.countdownLabel.locator(
      "xpath=ancestor::*[@role='dialog']"
    )
    await expect(countdownDialog).toBeVisible()

    await page.clock.fastForward(16_000)

    await expect(ui.levelOneInstructions).toBeVisible()
  })

  test("cancels the countdown when readiness breaks and restarts after recovery", async ({
    page,
    playwright,
  }) => {
    const { fixture, playerSessions, ui } = await prepareConsensusLobby(
      page,
      playwright,
      lobby
    )
    const [bobSession] = playerSessions
    if (!bobSession) throw new Error("Bob's test session is missing")

    await page.clock.install()
    await ui.readinessButton.click()
    await expect(ui.countdownValue).toContainText("15")

    const withdrawResponse = await bobSession.delete(
      gameApiPaths.ready(fixture.gameId)
    )
    expect(withdrawResponse.status()).toBe(200)
    await expect(ui.countdownLabel).toBeHidden()

    const restoreResponse = await bobSession.post(
      gameApiPaths.ready(fixture.gameId)
    )
    expect(restoreResponse.status()).toBe(200)
    await expect(ui.countdownValue).toContainText("15")
  })

  test("keeps the countdown running and recovers snapshots during an SSE interruption", async ({
    page,
    playwright,
  }) => {
    const { fixture, ui } = await prepareConsensusLobby(
      page,
      playwright,
      lobby,
      true
    )
    await ui.readinessButton.click()
    await expect(ui.countdownValue).toContainText("15")

    const recoveredSnapshot = page.waitForRequest((request) => {
      const requestUrl = new URL(request.url())
      return (
        request.method() === "GET" &&
        requestUrl.pathname === `/api/v1/games/${fixture.gameId}`
      )
    })
    await page.clock.fastForward(10_000)
    await recoveredSnapshot

    await expect(ui.countdownValue).toContainText("5")
  })

  test("refreshes the snapshot and restarts the countdown after a start conflict", async ({
    page,
    playwright,
  }) => {
    const { fixture, ui } = await prepareConsensusLobby(page, playwright, lobby)
    let returnedConflict = false
    await page.route(`**/api/v1/games/${fixture.gameId}`, async (route) => {
      if (route.request().method() === "PATCH" && !returnedConflict) {
        returnedConflict = true
        await route.fulfill({
          status: 409,
          contentType: "application/json",
          body: JSON.stringify({
            error: ApiErrorCode.GAME_REVISION_CONFLICT,
            message: "The game state has changed.",
          }),
        })
      } else {
        await route.continue()
      }
    })

    await page.clock.install()
    await ui.readinessButton.click()
    await expect(ui.countdownValue).toContainText("15")
    await page.clock.fastForward(16_000)

    await expect(ui.countdownValue).toContainText("15")
    await expect(ui.gameStartedHeading).toBeHidden()
    await page.clock.fastForward(16_000)

    await expect(ui.levelOneInstructions).toBeVisible()
  })

  test("shows a retry state after a non-conflict start failure", async ({
    page,
    playwright,
  }) => {
    const { fixture, ui } = await prepareConsensusLobby(page, playwright, lobby)
    let returnedFailure = false
    await page.route(`**/api/v1/games/${fixture.gameId}`, async (route) => {
      if (route.request().method() === "PATCH" && !returnedFailure) {
        returnedFailure = true
        await route.fulfill({
          status: 500,
          contentType: "application/json",
          body: JSON.stringify({ message: "Game start is unavailable." }),
        })
      } else {
        await route.continue()
      }
    })

    await page.clock.install()
    await ui.readinessButton.click()
    await expect(ui.countdownValue).toContainText("15")
    await page.clock.fastForward(16_000)

    await expect(ui.alert("The lobby is out of sync. Try again.")).toBeVisible()
    await expect(ui.countdownLabel).toBeHidden()
    await ui.retryButton.click()

    await expect(ui.countdownValue).toContainText("15")
    await page.clock.fastForward(16_000)
    await expect(ui.levelOneInstructions).toBeVisible()
  })
})
