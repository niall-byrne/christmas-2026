import { expect, test } from "@/e2e/resources/test"
import type { Page } from "@playwright/test"
import { waitForGameStateSubscribers } from "@/e2e/resources/redis"

test.describe("Game messaging user workflow", () => {
  const TEST_FIXTURES = {
    playerName: "Message Tester",
    rateLimitedMessage: "This message should remain in the composer",
    messages: [
      "First message",
      "Second message",
      "Third message",
      "Newest message",
    ],
  } as const

  async function startMessageDemo(page: Page) {
    await page.goto("/")
    await page
      .getByRole("textbox", { name: "Your player name" })
      .fill(TEST_FIXTURES.playerName)

    const gameCreated = page.waitForResponse(
      (response) =>
        response.request().method() === "POST" &&
        new URL(response.url()).pathname === "/api/v1/games" &&
        response.status() === 201
    )
    const eventStreamRequested = page.waitForRequest((request) =>
      /\/api\/v1\/games\/[^/]+\/events$/.test(request.url())
    )
    await page.getByRole("button", { name: "Start message demo" }).click()
    await expect(page.getByRole("textbox", { name: "Message" })).toBeVisible()
    const { gameId } = await (await gameCreated).json()
    await eventStreamRequested
    await waitForGameStateSubscribers(gameId)
  }

  async function sendDemoMessage(page: Page) {
    await startMessageDemo(page)
    const composer = page.getByRole("textbox", { name: "Message" })
    await composer.fill(TEST_FIXTURES.messages[0])
    await composer.press("Enter")
    await expect(page.getByText(TEST_FIXTURES.messages[0])).toBeVisible()
  }

  test.describe("when a player starts a demo and sends a message", () => {
    test.beforeEach(async ({ page }) => {
      await startMessageDemo(page)
      await page
        .getByRole("textbox", { name: "Message" })
        .fill(TEST_FIXTURES.messages[0])
      await page.getByRole("textbox", { name: "Message" }).press("Enter")
      await expect(page.getByText(TEST_FIXTURES.messages[0])).toBeVisible()
    })

    test("renders the accepted message with the sender identity", async ({
      page,
    }) => {
      await expect(
        page.getByRole("complementary", { name: "Game messages" })
      ).toBeVisible()
      await expect(
        page
          .getByRole("complementary", { name: "Game messages" })
          .getByText(TEST_FIXTURES.playerName)
      ).toBeVisible()
    })

    test("dismisses a toast when its dismiss button is activated", async ({
      page,
    }) => {
      const toast = page.locator(".game-message-toast")
      await toast
        .getByRole("button", {
          name: `Dismiss message from ${TEST_FIXTURES.playerName}`,
        })
        .click()
      await expect(toast).toHaveCount(0)
    })

    test("automatically dismisses the toast after three seconds", async ({
      page,
    }) => {
      await expect(page.locator(".game-message-toast")).toBeHidden({
        timeout: 5_000,
      })
    })

    test("positions the toast stack near the left edge on mobile", async ({
      page,
    }) => {
      const stack = page.getByRole("complementary", { name: "Game messages" })
      await page.setViewportSize({ width: 375, height: 812 })
      const bounds = await stack.boundingBox()
      expect(bounds).not.toBeNull()
      expect(bounds?.x).toBeGreaterThanOrEqual(0)
      expect(bounds?.x).toBeLessThan(20)
    })

    test("positions the toast stack near the right edge on desktop", async ({
      page,
    }) => {
      const stack = page.getByRole("complementary", { name: "Game messages" })
      await page.setViewportSize({ width: 1024, height: 768 })
      const bounds = await stack.boundingBox()
      expect(bounds).not.toBeNull()
      const rightOffset = 1024 - (bounds?.x ?? 0) - (bounds?.width ?? 0)
      expect(rightOffset).toBeGreaterThanOrEqual(0)
      expect(rightOffset).toBeLessThan(40)
    })

    test("applies and persists large-text mode", async ({ page }) => {
      await page.getByRole("button", { name: "Toggle large text mode" }).click()
      await expect(page.locator("html")).toHaveClass(/accessibility-large/)
      await expect
        .poll(() =>
          page.evaluate(() => localStorage.getItem("accessibility-large-text"))
        )
        .toBe("true")

      await page.reload()
      await expect(page.locator("html")).toHaveClass(/accessibility-large/)
    })
  })

  test.describe("when the toast is hovered", () => {
    test.beforeEach(async ({ page }) => {
      await page.clock.install()
      await sendDemoMessage(page)
    })

    test("pauses dismissal while hovered", async ({ page }) => {
      const toast = page.locator(".game-message-toast")
      await page.hover(".game-message-toast")
      await page.clock.fastForward(3_000)
      await expect(toast).toBeVisible()

      await page.mouse.move(0, 0)
      await page.clock.fastForward(3_000)
      await expect(toast).toBeHidden()
    })
  })

  test.describe("when the toast has keyboard focus", () => {
    test.beforeEach(async ({ page }) => {
      await page.clock.install()
      await sendDemoMessage(page)
    })

    test("pauses dismissal while focused", async ({ page }) => {
      const toast = page.locator(".game-message-toast")
      await toast.getByRole("button").focus()
      await page.clock.fastForward(3_000)
      await expect(toast).toBeVisible()

      await page.mouse.click(0, 0)
      await page.clock.fastForward(3_000)
      await expect(toast).toBeHidden()
    })
  })

  test.describe("when the message send limit has been reached", () => {
    let messageRequestCount: number

    test.beforeEach(async ({ page }) => {
      messageRequestCount = 0
      await page.clock.install()
      await page.route("**/api/v1/games/*/messages", async (route) => {
        messageRequestCount += 1
        await route.continue()
      })
      await startMessageDemo(page)
      const composer = page.getByRole("textbox", { name: "Message" })

      for (let attempt = 0; attempt < 5; attempt += 1) {
        await composer.fill(`Message ${attempt + 1}`)
        await composer.press("Enter")
        await expect(composer).toHaveValue("")
      }

      await composer.fill(TEST_FIXTURES.rateLimitedMessage)
      await composer.press("Enter")
      await expect(page.getByRole("alert")).toBeVisible()
    })

    test("retains a rate-limited message without automatically retrying", async ({
      page,
    }) => {
      const composer = page.getByRole("textbox", { name: "Message" })
      await expect(page.locator('p[role="alert"]')).toContainText(
        "Try again in"
      )
      await expect(composer).toHaveValue(TEST_FIXTURES.rateLimitedMessage)
      await expect(composer).toHaveAttribute("aria-invalid", "true")
      expect(messageRequestCount).toBe(6)
    })
  })

  test.describe("when four messages arrive in one game", () => {
    test.beforeEach(async ({ page }) => {
      await page.clock.install()
      await startMessageDemo(page)
      const composer = page.getByRole("textbox", { name: "Message" })

      for (const message of TEST_FIXTURES.messages) {
        await composer.fill(message)
        await composer.press("Enter")
        await expect(page.getByText(message)).toBeVisible()
      }
    })

    test("shows only the newest three toasts", async ({ page }) => {
      const toasts = page.locator(".game-message-toast")
      await expect(toasts).toHaveCount(3)
      await expect(toasts.nth(0)).toContainText(TEST_FIXTURES.messages[3])
      await expect(toasts.nth(1)).toContainText(TEST_FIXTURES.messages[2])
      await expect(toasts.nth(2)).toContainText(TEST_FIXTURES.messages[1])
      await expect(page.getByText(TEST_FIXTURES.messages[0])).toHaveCount(0)
    })
  })
})
