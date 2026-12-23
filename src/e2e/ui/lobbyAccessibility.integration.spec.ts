import { expect, test } from "@/e2e/resources/test"
import {
  createAndJoinAliceTeam,
  createLobbyGame,
  openLobby,
} from "@/e2e/resources/lobbyUiTestHelpers"
import { createLobbyTestHelpers } from "@/e2e/resources/lobbyTestHelpers"
import { LobbyPage } from "@/e2e/resources/lobbyPage"

test.describe("Lobby accessibility and mobile layout", () => {
  const lobby = createLobbyTestHelpers()

  test.afterEach(async () => lobby.dispose())

  test("keeps the lobby within a mobile viewport and persists large-text mode", async ({
    page,
    playwright,
  }) => {
    const { gameId } = await createLobbyGame(playwright, lobby)
    const ui = new LobbyPage(page)
    await page.setViewportSize({ width: 375, height: 812 })
    await openLobby(ui, gameId)

    await expect(ui.claimHeading).toBeVisible()
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth
      )
    ).toBe(true)

    await page.getByRole("button", { name: "Open game menu" }).click()
    await ui.accessibilityToggle.click()
    await page.getByRole("button", { name: "Close game menu" }).click()
    await expect(ui.largeTextRoot).toHaveClass(/accessibility-large/)
    await expect
      .poll(() =>
        page.evaluate(() => localStorage.getItem("accessibility-large-text"))
      )
      .toBe("true")

    await page.reload()

    await expect(ui.largeTextRoot).toHaveClass(/accessibility-large/)
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth
      )
    ).toBe(true)
  })

  test("keeps landscape controls usable with large text", async ({
    page,
    playwright,
  }) => {
    const ui = new LobbyPage(page)
    await page.setViewportSize({ width: 812, height: 375 })
    await createAndJoinAliceTeam(ui, playwright, lobby)
    await ui.accessibilityToggle.click()

    await expect(ui.largeTextRoot).toHaveClass(/accessibility-large/)
    await expect(ui.readinessButton).toBeVisible()
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth
      )
    ).toBe(true)

    const targetSizes = await page
      .locator("main button:visible")
      .evaluateAll((buttons) =>
        buttons.map((button) => {
          const bounds = button.getBoundingClientRect()
          return { width: bounds.width, height: bounds.height }
        })
      )
    expect(targetSizes.length).toBeGreaterThan(0)
    expect(
      targetSizes.every(({ width, height }) => width >= 48 && height >= 48)
    ).toBe(true)

    const badgeColors = await ui
      .teamCard("North")
      .getByText("Not ready", { exact: true })
      .evaluate((element) => {
        const style = getComputedStyle(element)
        return {
          foreground: style.color.match(/\d+/g)?.map(Number),
          background: style.backgroundColor.match(/\d+/g)?.map(Number),
        }
      })
    if (!badgeColors.foreground || !badgeColors.background) {
      throw new Error("Could not read team readiness badge colors")
    }
    const contrast = contrastRatio(
      badgeColors.foreground,
      badgeColors.background
    )
    expect(contrast).toBeGreaterThanOrEqual(7)
  })
})

function contrastRatio(foreground: number[], background: number[]): number {
  function luminance([red, green, blue]: number[]) {
    const channels = [red, green, blue].map((channel) => {
      const normalized = channel / 255
      return normalized <= 0.04045
        ? normalized / 12.92
        : ((normalized + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * channels[0]! + 0.7152 * channels[1]! + 0.0722 * channels[2]!
  }

  const [lighter, darker] = [luminance(foreground), luminance(background)].sort(
    (first, second) => second - first
  )
  return (lighter! + 0.05) / (darker! + 0.05)
}
