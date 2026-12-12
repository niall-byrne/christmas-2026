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
})
