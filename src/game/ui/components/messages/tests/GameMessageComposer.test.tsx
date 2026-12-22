import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { GameMessageComposer } from "@/game/ui/components/messages/GameMessageComposer"
import { gameSoundEvents } from "@/game/ui/sound/gameSoundEventGenerator"

describe("GameMessageComposer", () => {
  const TEST_FIXTURES = {
    gameId: "a1b2c3d4e5f6g7h8i9j0k1l2",
    message: "A message to send",
    invalidMessage: "   ",
  } as const

  let fetchMock: ReturnType<typeof vi.fn>

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  describe("when the player has not claimed an identity", () => {
    beforeEach(() => {
      fetchMock = vi.fn()
      vi.stubGlobal("fetch", fetchMock)
      render(
        <GameMessageComposer
          gameId={TEST_FIXTURES.gameId}
          hasPlayerIdentity={false}
        />
      )
    })

    it("does not render a composer", () => {
      expect(screen.queryByRole("textbox", { name: "Message" })).toBeNull()
    })
  })

  describe("when an identified player views the composer", () => {
    beforeEach(() => {
      render(
        <GameMessageComposer gameId={TEST_FIXTURES.gameId} hasPlayerIdentity />
      )
    })

    it("hides the Enter keyboard hint on mobile", () => {
      expect(screen.getByText("Press Enter to send").className).toContain(
        "hidden"
      )
    })
  })

  describe("when an identified player sends a valid message", () => {
    beforeEach(async () => {
      fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 202 }))
      vi.stubGlobal("fetch", fetchMock)
      render(
        <GameMessageComposer gameId={TEST_FIXTURES.gameId} hasPlayerIdentity />
      )
      fireEvent.change(screen.getByRole("textbox", { name: "Message" }), {
        target: { value: TEST_FIXTURES.message },
      })
      fireEvent.submit(
        screen.getByRole("textbox", { name: "Message" }).closest("form")!
      )
      await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce())
    })

    it("posts the trimmed message to the game endpoint", () => {
      expect(fetchMock).toHaveBeenCalledWith(
        `/api/v1/games/${TEST_FIXTURES.gameId}/messages`,
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({ text: TEST_FIXTURES.message }),
        })
      )
    })

    it("clears the composer after a successful response", () => {
      expect(
        (screen.getByRole("textbox", { name: "Message" }) as HTMLInputElement)
          .value
      ).toBe("")
    })
  })

  describe("when the server rejects a message", () => {
    beforeEach(async () => {
      vi.spyOn(gameSoundEvents, "error")
      fetchMock = vi
        .fn()
        .mockResolvedValue(
          Response.json(
            { message: "Too many requests", error: "RATE_LIMITED" },
            { status: 429, headers: { "Retry-After": "4" } }
          )
        )
      vi.stubGlobal("fetch", fetchMock)
      render(
        <GameMessageComposer gameId={TEST_FIXTURES.gameId} hasPlayerIdentity />
      )
      fireEvent.change(screen.getByRole("textbox", { name: "Message" }), {
        target: { value: TEST_FIXTURES.message },
      })
      fireEvent.submit(
        screen.getByRole("textbox", { name: "Message" }).closest("form")!
      )
      await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce())
    })

    it("keeps the message text available for an explicit retry", () => {
      expect(
        (screen.getByRole("textbox", { name: "Message" }) as HTMLInputElement)
          .value
      ).toBe(TEST_FIXTURES.message)
    })

    it("shows the rate limit retry delay", () => {
      expect(screen.getByRole("alert").textContent).toContain(
        "Try again in 4 seconds."
      )
    })

    it("emits an error sound event for the rejected message", () => {
      expect(gameSoundEvents.error).toHaveBeenCalledWith(TEST_FIXTURES.gameId)
    })
  })

  describe("when a message contains only whitespace", () => {
    beforeEach(() => {
      vi.spyOn(gameSoundEvents, "error")
      fetchMock = vi.fn()
      vi.stubGlobal("fetch", fetchMock)
      render(
        <GameMessageComposer gameId={TEST_FIXTURES.gameId} hasPlayerIdentity />
      )
      fireEvent.change(screen.getByRole("textbox", { name: "Message" }), {
        target: { value: TEST_FIXTURES.invalidMessage },
      })
      fireEvent.submit(
        screen.getByRole("textbox", { name: "Message" }).closest("form")!
      )
    })

    it("shows a validation error and emits an error sound event", () => {
      expect(screen.getByRole("alert").textContent).toBe(
        "Enter a message of 1 to 160 characters."
      )
      expect(gameSoundEvents.error).toHaveBeenCalledWith(TEST_FIXTURES.gameId)
      expect(fetchMock).not.toHaveBeenCalled()
    })
  })
})
