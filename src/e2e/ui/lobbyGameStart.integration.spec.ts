import { expect, test } from "@/e2e/resources/test"
import { gameApiPaths } from "@/e2e/resources/gameApiPaths"
import type { GameReadResponse } from "@/contracts/game/api/data/game"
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

test.describe("Lobby game start UI", () => {
  const lobby = createLobbyTestHelpers()

  test.afterEach(async () => lobby.dispose())

  test("shows a foreground countdown and starts the game after consensus", async ({
    page,
    playwright,
  }) => {
    const fixture = await createLobbyGame(playwright, lobby, TEST_LOBBY)
    const playerSessions = await lobby.createPlayerSessions(
      playwright,
      fixture.roomSession,
      3
    )
    const [bobSession, caraSession, danSession] = playerSessions
    const north = await teamCreate(fixture.roomSession, fixture.gameId)
    const south = await teamCreate(fixture.roomSession, fixture.gameId)
    await Promise.all([
      playerClaim(bobSession!, fixture.gameId, "Bob"),
      playerClaim(caraSession!, fixture.gameId, "Cara"),
      playerClaim(danSession!, fixture.gameId, "Dan"),
    ])
    await Promise.all([
      bobSession!.post(gameApiPaths.teamPlayers(fixture.gameId, north.teamId)),
      caraSession!.post(gameApiPaths.teamPlayers(fixture.gameId, south.teamId)),
      danSession!.post(gameApiPaths.teamPlayers(fixture.gameId, south.teamId)),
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
    const claimedNames = [
      ...snapshot.teams.flatMap((team) =>
        team.players.map((player) => player.name)
      ),
      ...snapshot.unassignedPlayers.map((player) => player.name),
    ]
    expect(claimedNames).not.toContain("Alice")

    const ui = new LobbyPage(page)
    await openLobby(ui, fixture.gameId)
    await claimAlice(ui)
    await expect(ui.joinTeamButton("Reindeer")).toBeEnabled()
    await ui.joinTeamButton("Reindeer").click()
    await expect(ui.teamCard("Reindeer")).toContainText("Alice (You)")
    await expect(ui.readinessButton).toBeEnabled()
    await page.clock.install()
    await ui.readinessButton.click()
    await expect(ui.countdownLabel).toBeVisible()
    await expect(ui.countdownValue).toContainText("15")
    const countdownBounds = await ui.countdownLabel.boundingBox()
    expect(countdownBounds).not.toBeNull()
    expect(countdownBounds!.y).toBeLessThan(200)

    await page.clock.fastForward(16_000)

    await expect(ui.gameStartedHeading).toBeVisible()
  })
})
