import { expect, test } from "@/e2e/resources/test"
import { createLobbyGame, openLobby } from "@/e2e/resources/lobbyUiTestHelpers"
import { createLobbyTestHelpers } from "@/e2e/resources/lobbyTestHelpers"
import { LobbyPage } from "@/e2e/resources/lobbyPage"

test.describe("Lobby room access and player identity", () => {
  const lobby = createLobbyTestHelpers()

  test.afterEach(async () => lobby.dispose())

  test.describe("when the room requires a password", () => {
    test("shows password entry when the link has no password", async ({
      page,
      playwright,
    }) => {
      const { gameId } = await createLobbyGame(playwright, lobby)
      const ui = new LobbyPage(page)

      await ui.goto(gameId)

      await expect(ui.passwordInput).toBeVisible()
      await expect(ui.enterRoomButton).toBeDisabled()
    })

    test("keeps the password form visible after an incorrect password", async ({
      page,
      playwright,
    }) => {
      const { gameId } = await createLobbyGame(playwright, lobby)
      const ui = new LobbyPage(page)

      await ui.goto(gameId)
      await ui.passwordInput.fill("incorrect-password")
      await ui.enterRoomButton.click()

      await expect(ui.alert("The room password is incorrect.")).toHaveText(
        "The room password is incorrect."
      )
      await expect(ui.passwordInput).toBeVisible()
      await expect(ui.claimHeading).toBeHidden()
    })

    test("uses a valid linked password and removes it from the address", async ({
      page,
      playwright,
    }) => {
      const { gameId } = await createLobbyGame(playwright, lobby)
      const ui = new LobbyPage(page)

      await openLobby(ui, gameId)

      await expect(ui.claimNameButton("Alice")).toBeVisible()
      await expect
        .poll(() => new URL(page.url()).searchParams.has("password"))
        .toBe(false)
    })
  })

  test.describe("when the player has claimed a name", () => {
    let ui: LobbyPage

    test.beforeEach(async ({ page, playwright }) => {
      const { gameId } = await createLobbyGame(playwright, lobby)
      ui = new LobbyPage(page)
      await openLobby(ui, gameId)
      await ui.claimNameButton("Alice").click()
      await expect(ui.playingAsButton("Alice")).toBeVisible()
    })

    test("restores the player identity after a page reload", async ({
      page,
    }) => {
      await page.reload()

      await expect(ui.playingAsButton("Alice")).toBeVisible()
      await expect(ui.teamHeading).toBeVisible()
    })

    test("shows a retry state when identity recovery fails with a cached snapshot", async ({
      page,
    }) => {
      let identityFailed = false
      await page.route("**/api/v1/games/*/players/me", async (route) => {
        if (!identityFailed) {
          identityFailed = true
          await route.fulfill({
            status: 503,
            contentType: "application/json",
            body: JSON.stringify({ message: "Identity lookup unavailable." }),
          })
        } else {
          await route.continue()
        }
      })
      await page.reload()

      await expect(
        ui.alert("The lobby is out of sync. Try again.")
      ).toBeVisible()
      await expect(ui.teamHeading).toBeHidden()
      await ui.retryButton.click()

      await expect(ui.teamHeading).toBeVisible()
      await expect(ui.playingAsButton("Alice")).toBeVisible()
    })

    test("allows the player to leave the game and reclaim their name", async () => {
      await ui.leaveGameButton.click()
      const dialog = ui.dialog("Leave the game?")
      await ui.dialogAction("Leave the game?", "Leave game").click()

      await expect(dialog).toBeHidden()
      await expect(ui.claimNameButton("Alice")).toBeVisible()
    })

    test.describe("when leaving the game fails", () => {
      test.beforeEach(async ({ page }) => {
        await page.route("**/api/v1/games/*/players", async (route) => {
          if (route.request().method() === "DELETE") {
            await route.fulfill({
              status: 503,
              contentType: "application/json",
              body: JSON.stringify({ message: "The game could not be left." }),
            })
          } else {
            await route.continue()
          }
        })
        await ui.leaveGameButton.click()
        await ui.dialogAction("Leave the game?", "Leave game").click()
      })

      test("keeps the confirmation open and preserves the claimed identity", async () => {
        await expect(ui.dialog("Leave the game?")).toBeVisible()
        await expect(ui.alert("The game could not be left.")).toBeVisible()
        await expect(ui.playingAsButton("Alice")).toBeVisible()
      })
    })
  })

  test.describe("when the game has expired", () => {
    test("shows the unavailable state and retries the game lookup", async ({
      page,
      playwright,
    }) => {
      const { gameId } = await createLobbyGame(playwright, lobby)
      const ui = new LobbyPage(page)
      await openLobby(ui, gameId)
      await lobby.createStateInspector().removeGameRecord(gameId)

      await page.reload()

      await expect(ui.unavailableMessage).toBeVisible()
      await ui.retryButton.click()
      await expect(ui.unavailableMessage).toBeVisible()
    })
  })
})
