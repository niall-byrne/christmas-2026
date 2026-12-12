import { expect, test } from "@/e2e/resources/test"
import { gameApiPaths } from "@/e2e/resources/gameApiPaths"
import { createLobbyTestHelpers } from "@/e2e/resources/lobbyTestHelpers"
import {
  createLobbyGame,
  openLobby,
  TEST_LOBBY,
} from "@/e2e/resources/lobbyUiTestHelpers"
import { LobbyPage } from "@/e2e/resources/lobbyPage"
import { playerClaim } from "@/e2e/resources/players"

test.describe("Lobby removal vote UI", () => {
  const lobby = createLobbyTestHelpers()
  let ui: LobbyPage

  test.afterEach(async () => lobby.dispose())

  test.beforeEach(async ({ page, playwright }) => {
    const fixture = await createLobbyGame(playwright, lobby, TEST_LOBBY)
    const playerSessions = await lobby.createPlayerSessions(
      playwright,
      fixture.roomSession,
      3
    )
    const [bobSession, caraSession, danSession] = playerSessions
    await Promise.all([
      playerClaim(bobSession!, fixture.gameId, "Bob"),
      playerClaim(caraSession!, fixture.gameId, "Cara"),
      playerClaim(danSession!, fixture.gameId, "Dan"),
    ])

    ui = new LobbyPage(page)
    await openLobby(ui, fixture.gameId)
    await ui.claimNameButton("Alice").click()
    await expect(ui.playingAsButton("Alice")).toBeVisible()
    await ui.createTeamButton.click()
    await ui.teamNameInput().fill("Reindeer")
    await ui.teamColorOption("Blue").check()
    const teamCreationResponse = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname.endsWith("/teams") &&
        response.request().method() === "POST"
    )
    await ui
      .dialog("Create a team")
      .getByRole("button", { name: "Create team", exact: true })
      .click()
    const { teamId } = (await (await teamCreationResponse).json()) as {
      teamId: string
    }
    await bobSession!.post(gameApiPaths.teamPlayers(fixture.gameId, teamId))
    await expect(ui.teamCard("Reindeer")).toContainText("Bob")
    await expect(ui.playerDetailsButton("Bob")).toContainText("Bob")
    await ui.playerDetailsButton("Bob").click()
    await expect(ui.pageHeading("Bob")).toBeVisible()
    await ui.removalVoteButton.click()
    await expect(ui.dialog("Vote to remove this player?")).toBeVisible()
  })

  test("records the player's approval and allows it to be retracted", async () => {
    await ui.dialogAction("Vote to remove this player?", "Submit vote").click()

    await expect(ui.retractVoteButton).toHaveCount(1)
    await ui.retractVoteButton.click()
    await expect(ui.dialog("Retract your approval?")).toBeVisible()
    await ui.dialogAction("Retract your approval?", "Retract approval").click()

    await expect(ui.dialog("Retract your approval?")).toBeHidden()
    await expect(ui.removalVoteButton).toBeVisible()
    await expect(ui.retractVoteButton).toHaveCount(0)
  })

  test.describe("when submitting an approval fails", () => {
    test.beforeEach(async ({ page }) => {
      await page.route("**/remove-vote", async (route) => {
        if (route.request().method() === "POST") {
          await route.fulfill({
            status: 500,
            contentType: "application/json",
            body: JSON.stringify({
              message: "The vote could not be submitted.",
            }),
          })
        } else {
          await route.continue()
        }
      })
      await ui
        .dialogAction("Vote to remove this player?", "Submit vote")
        .click()
    })

    test("keeps the confirmation open with a visible retry path", async () => {
      const dialog = ui.dialog("Vote to remove this player?")
      await expect(dialog).toBeVisible()
      await expect(ui.alert("The vote could not be submitted.")).toBeVisible()
      await expect(
        dialog.getByRole("button", { name: "Submit vote", exact: true })
      ).toBeEnabled()
    })
  })

  test.describe("when retracting an approval fails", () => {
    test.beforeEach(async ({ page }) => {
      await ui
        .dialogAction("Vote to remove this player?", "Submit vote")
        .click()
      await expect(ui.retractVoteButton).toBeVisible()
      await ui.retractVoteButton.click()
      await expect(ui.dialog("Retract your approval?")).toBeVisible()
      await page.route("**/remove-vote", async (route) => {
        if (route.request().method() === "DELETE") {
          await route.fulfill({
            status: 500,
            contentType: "application/json",
            body: JSON.stringify({
              message: "Your approval could not be retracted.",
            }),
          })
        } else {
          await route.continue()
        }
      })
      await ui
        .dialogAction("Retract your approval?", "Retract approval")
        .click()
    })

    test("keeps the retract confirmation open with a retry path", async () => {
      const dialog = ui.dialog("Retract your approval?")
      await expect(dialog).toBeVisible()
      await expect(
        ui.alert("Your approval could not be retracted.")
      ).toBeVisible()
      await expect(
        dialog.getByRole("button", {
          name: "Retract approval",
          exact: true,
        })
      ).toBeEnabled()
    })
  })

  test("shows a retry instead of a vote action when status lookup fails", async ({
    page,
  }) => {
    await ui.dialogAction("Vote to remove this player?", "Cancel").click()
    await page.getByRole("button", { name: /Back to lobby/ }).click()
    await expect(ui.teamHeading).toBeVisible()

    let statusFailed = false
    await page.route("**/remove-vote", async (route) => {
      if (route.request().method() === "GET" && !statusFailed) {
        statusFailed = true
        await route.fulfill({
          status: 503,
          contentType: "application/json",
          body: JSON.stringify({ message: "Vote status service unavailable." }),
        })
      } else {
        await route.continue()
      }
    })
    await page.reload()
    await expect(ui.teamHeading).toBeVisible()
    await ui.playerDetailsButton("Bob").click()

    await expect(ui.alert("Vote status service unavailable.")).toBeVisible()
    await expect(ui.removalVoteButton).toHaveCount(0)
    await page.getByRole("button", { name: "Retry", exact: true }).click()

    await expect(ui.removalVoteButton).toBeVisible()
  })
})
