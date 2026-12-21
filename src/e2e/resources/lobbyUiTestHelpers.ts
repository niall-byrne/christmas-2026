import { expect } from "@playwright/test"
import { gameSessionCreate } from "@/e2e/resources/games"
import {
  createLobbyTestHelpers,
  LOBBY_TEST_GAMES,
} from "@/e2e/resources/lobbyTestHelpers"
import { LobbyPage } from "@/e2e/resources/lobbyPage"
import { TEST_FIXTURES } from "@/e2e/resources/fixtures"

export const TEST_LOBBY = {
  ...LOBBY_TEST_GAMES.fourPlayers,
  password: TEST_FIXTURES.game.password,
}

export async function createLobbyGame(
  playwright: Parameters<typeof gameSessionCreate>[0],
  lobby: ReturnType<typeof createLobbyTestHelpers>,
  game = TEST_FIXTURES.game
) {
  const fixture = await gameSessionCreate(playwright, game)
  return {
    gameId: fixture.gameId,
    roomSession: lobby.track(fixture.session),
  }
}

export async function openLobby(ui: LobbyPage, gameId: string) {
  await ui.goto(gameId, TEST_FIXTURES.game.password)
  await expect(ui.claimHeading).toBeVisible()
}

export async function claimAlice(ui: LobbyPage) {
  await ui.claimNameButton("Alice").click()
  await expect(ui.playingAsButton("Alice")).toBeVisible()
}

async function createLobbyTeam(ui: LobbyPage, name: string, color: string) {
  await ui.createTeamButton.click()
  const dialog = ui.dialog("Create a team")
  await ui.teamNameInput().fill(name)
  await ui.teamColorOption(color).check()
  await dialog.getByRole("button", { name: "Create team", exact: true }).click()
  await expect(ui.teamCard(name)).toBeVisible()
}

export async function createAndJoinAliceTeam(
  ui: LobbyPage,
  playwright: Parameters<typeof gameSessionCreate>[0],
  lobby: ReturnType<typeof createLobbyTestHelpers>
) {
  const { gameId } = await createLobbyGame(playwright, lobby)
  await openLobby(ui, gameId)
  await claimAlice(ui)
  await createLobbyTeam(ui, "North", "Blue")
  if (!(await ui.teamCard("North").getByText("Alice (You)").isVisible())) {
    await ui.joinTeamButton("North").click()
  }
  await expect(ui.teamCard("North")).toContainText("Alice (You)")
  return gameId
}
