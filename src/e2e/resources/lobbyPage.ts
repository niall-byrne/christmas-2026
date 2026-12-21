import type { Locator, Page } from "@playwright/test"
import { E2E_BASE_URL } from "@/e2e/resources/api"

export class LobbyPage {
  constructor(private readonly page: Page) {}

  async goto(gameId: string, password?: string) {
    const url = new URL(
      `/play/game/${encodeURIComponent(gameId)}`,
      E2E_BASE_URL
    )
    if (password) url.searchParams.set("password", password)
    await this.page.goto(url.toString())
  }

  get levelOneInstructions() {
    return this.page.getByRole("region", { name: "Level 1 instructions" })
  }

  get heading() {
    return this.page.getByRole("heading", {
      name: "Lobby",
      exact: true,
    })
  }

  pageHeading(name: string) {
    return this.page.getByRole("heading", { name, exact: true })
  }

  text(content: string) {
    return this.page.getByText(content, { exact: true })
  }

  alert(content: string) {
    return this.page.getByRole("alert").filter({ hasText: content })
  }

  get passwordInput() {
    return this.page.getByRole("textbox", { name: "Room password" })
  }

  get enterRoomButton() {
    return this.page.getByRole("button", { name: "Enter room", exact: true })
  }

  get claimHeading() {
    return this.page.getByRole("heading", { name: "Claim a name" })
  }

  claimNameButton(name: string) {
    return this.page.getByRole("button", {
      name: `Claim name: ${name}`,
      exact: true,
    })
  }

  get teamHeading() {
    return this.page.getByRole("heading", { name: "Teams", exact: true })
  }

  get createTeamButton() {
    return this.page.getByRole("button", { name: "Create team" })
  }

  teamNameInput() {
    return this.page.getByRole("textbox", { name: "Team name" })
  }

  teamColorOption(name: string) {
    return this.page.getByRole("radio", { name, exact: true })
  }

  dialog(title: string) {
    return this.page.getByRole("dialog", { name: title })
  }

  dialogAction(title: string, name: string) {
    return this.dialog(title).getByRole("button", { name, exact: true })
  }

  teamCard(name: string): Locator {
    return this.page
      .locator("article")
      .filter({ has: this.page.getByRole("heading", { name, exact: true }) })
  }

  openTeamButton(name: string) {
    return this.teamCard(name)
      .getByRole("button")
      .filter({ has: this.page.getByRole("heading", { name, exact: true }) })
  }

  joinTeamButton(name: string) {
    return this.teamCard(name).getByRole("button", {
      name: "Join team",
      exact: true,
    })
  }

  playerButton(name: string) {
    return this.page.getByRole("button", { name: new RegExp(`^${name}\\b`) })
  }

  playerDetailsButton(name: string) {
    return this.page.getByRole("button", {
      name: new RegExp(`^${name}\\b.*View details`),
    })
  }

  playingAsButton(name: string) {
    return this.page.getByRole("button", {
      name: new RegExp(`^${name} \\(You\\).*View details`),
    })
  }

  unassignedPlayerButton(name: string) {
    return this.playerDetailsButton(name)
  }

  get leaveGameButton() {
    return this.page.getByRole("button", { name: "Leave game", exact: true })
  }

  get leaveTeamButton() {
    return this.page.getByRole("button", { name: "Leave team", exact: true })
  }

  get removalVoteButton() {
    return this.page.getByRole("button", {
      name: "Vote to remove",
      exact: true,
    })
  }

  get retractVoteButton() {
    return this.page.getByRole("button", {
      name: "Retract my approval",
      exact: true,
    })
  }

  teamDetailsHeading(name: string) {
    return this.page.getByRole("heading", {
      name,
      exact: true,
      level: 2,
    })
  }

  get readinessButton() {
    return this.page.getByRole("button", { name: /^(READY!|WAITING…)$/ })
  }

  get accessibilityToggle() {
    return this.page.getByRole("button", { name: "Toggle large text mode" })
  }

  get gameStartedHeading() {
    return this.page.getByRole("heading", { name: "Game already started" })
  }

  get unavailableMessage() {
    return this.page.getByText("This game is unavailable or has expired.", {
      exact: true,
    })
  }

  get retryButton() {
    return this.page.getByRole("button", { name: "Retry", exact: true })
  }

  get largeTextRoot() {
    return this.page.locator("html")
  }

  get countdownLabel() {
    return this.page.getByText("Game starts in", { exact: true })
  }

  get countdownValue() {
    return this.page.locator("p[aria-hidden='true']").filter({
      hasText: /^\d+$/,
    })
  }
}
