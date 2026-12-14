import { expect, test } from "@/e2e/resources/test"
import { createAndJoinAliceTeam } from "@/e2e/resources/lobbyUiTestHelpers"
import { createLobbyTestHelpers } from "@/e2e/resources/lobbyTestHelpers"
import { LobbyPage } from "@/e2e/resources/lobbyPage"

test.describe("Lobby team UI", () => {
  const lobby = createLobbyTestHelpers()
  let ui: LobbyPage

  test.afterEach(async () => lobby.dispose())

  test.beforeEach(async ({ page, playwright }) => {
    ui = new LobbyPage(page)
    await createAndJoinAliceTeam(ui, playwright, lobby)
  })

  test("shows the named color and open slot without exposing a color code", async () => {
    await expect(ui.teamCard("North")).toContainText("Team color: Blue")
    await expect(ui.teamCard("North")).toContainText("Open slot")
    await expect(ui.teamCard("North")).not.toContainText("#1e40af")
  })

  test("makes the player details action visible on each player entry", async () => {
    await expect(ui.playerDetailsButton("Alice")).toBeVisible()
    await ui.playerDetailsButton("Alice").click()

    await expect(ui.pageHeading("Player details")).toBeVisible()
    await expect(ui.text("Readiness: Not ready")).toBeVisible()
  })

  test("lets the player become ready and then withdraw readiness", async ({
    page,
  }) => {
    const readinessResponse = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname.endsWith("/players/ready") &&
        response.request().method() === "POST"
    )
    await expect(ui.readinessButton).toBeEnabled()
    await ui.readinessButton.click()
    expect((await readinessResponse).status()).toBe(200)

    const waitingDialog = ui.dialog("Waiting for other players...")
    await expect(waitingDialog).toBeVisible()
    await expect(ui.teamCard("North")).toContainText("Ready")

    await ui
      .dialogAction("Waiting for other players...", "I'm not ready yet.")
      .click()

    await expect(waitingDialog).toBeHidden()
    await expect(ui.teamCard("North")).toContainText("Not ready")
  })

  test.describe("when becoming ready fails", () => {
    test.beforeEach(async ({ page }) => {
      await page.route("**/api/v1/games/*/players/ready", async (route) => {
        await route.fulfill({
          status: 500,
          contentType: "application/json",
          body: JSON.stringify({ message: "Readiness could not be updated." }),
        })
      })
      await ui.readinessButton.click()
    })

    test("keeps the readiness control available and shows the error", async () => {
      await expect(ui.alert("Readiness could not be updated.")).toBeVisible()
      await expect(ui.readinessButton).toBeEnabled()
      await expect(ui.dialog("Waiting for other players...")).toBeHidden()
    })
  })

  test.describe("when withdrawing readiness fails", () => {
    test.beforeEach(async ({ page }) => {
      await ui.readinessButton.click()
      await expect(ui.dialog("Waiting for other players...")).toBeVisible()
      await page.route("**/api/v1/games/*/players/ready", async (route) => {
        if (route.request().method() === "DELETE") {
          await route.fulfill({
            status: 500,
            contentType: "application/json",
            body: JSON.stringify({
              message: "Readiness could not be withdrawn.",
            }),
          })
        } else {
          await route.continue()
        }
      })
      await ui
        .dialogAction("Waiting for other players...", "I'm not ready yet.")
        .click()
    })

    test("keeps the waiting dialog open and shows the error", async () => {
      const dialog = ui.dialog("Waiting for other players...")
      await expect(dialog).toBeVisible()
      await expect(ui.alert("Readiness could not be withdrawn.")).toBeVisible()
    })
  })

  test.describe("when team creation fails", () => {
    test.beforeEach(async ({ page }) => {
      await page.route("**/api/v1/games/*/teams", async (route) => {
        if (route.request().method() === "POST") {
          await route.fulfill({
            status: 500,
            contentType: "application/json",
            body: JSON.stringify({ message: "The team could not be created." }),
          })
        } else {
          await route.continue()
        }
      })
      await ui.createTeamButton.click()
      await ui.teamNameInput().fill("East")
      await ui.teamColorOption("Red").check()
      await ui.dialogAction("Create a team", "Create team").click()
    })

    test("keeps the form open with its values and shows the error", async () => {
      const dialog = ui.dialog("Create a team")
      await expect(dialog).toBeVisible()
      await expect(ui.teamNameInput()).toHaveValue("East")
      await expect(ui.teamColorOption("Red")).toBeChecked()
      await expect(ui.alert("The team could not be created.")).toBeVisible()
    })
  })

  test.describe("when leaving a team fails", () => {
    test.beforeEach(async ({ page }) => {
      await ui.openTeamButton("North").click()
      await ui.leaveTeamButton.click()
      await page.route("**/api/v1/games/*/teams/*/players", async (route) => {
        if (route.request().method() === "DELETE") {
          await route.fulfill({
            status: 500,
            contentType: "application/json",
            body: JSON.stringify({ message: "The team could not be left." }),
          })
        } else {
          await route.continue()
        }
      })
      await ui.dialogAction("Leave this team?", "Leave team").click()
    })

    test("keeps the confirmation open and shows the error", async () => {
      await expect(ui.dialog("Leave this team?")).toBeVisible()
      await expect(ui.alert("The team could not be left.")).toBeVisible()
      await expect(ui.teamDetailsHeading("North")).toBeVisible()
    })
  })

  test("lets the player cancel leaving a team", async () => {
    await ui.openTeamButton("North").click()
    await ui.leaveTeamButton.click()
    const dialog = ui.dialog("Leave this team?")

    await ui.dialogAction("Leave this team?", "Cancel").click()

    await expect(dialog).toBeHidden()
    await expect(ui.teamDetailsHeading("North")).toBeVisible()
  })

  test.describe("when the leave-team dialog is open", () => {
    test.beforeEach(async () => {
      await ui.openTeamButton("North").click()
      await ui.leaveTeamButton.click()
      await expect(ui.dialog("Leave this team?")).toBeVisible()
    })

    test("wraps keyboard focus from the first action to the last", async ({
      page,
    }) => {
      await page.keyboard.press("Shift+Tab")

      await expect(ui.dialogAction("Leave this team?", "Cancel")).toBeFocused()
    })

    test("closes on Escape and restores focus to the opener", async ({
      page,
    }) => {
      await page.keyboard.press("Escape")

      await expect(ui.dialog("Leave this team?")).toBeHidden()
      await expect(ui.leaveTeamButton).toBeFocused()
    })
  })

  test("lets the player leave a team and returns them to the unassigned list", async () => {
    await ui.openTeamButton("North").click()
    await ui.leaveTeamButton.click()
    await ui.dialogAction("Leave this team?", "Leave team").click()

    await expect(ui.teamHeading).toBeVisible()
    await expect(ui.unassignedPlayerButton("Alice")).toBeVisible()
    await expect(ui.teamCard("North")).toHaveCount(0)
  })
})
