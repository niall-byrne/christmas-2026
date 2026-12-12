import { expect, test } from "@/e2e/resources/test"
import { createLobbyGame, openLobby } from "@/e2e/resources/lobbyUiTestHelpers"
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

    await ui.accessibilityToggle.click()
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
})
