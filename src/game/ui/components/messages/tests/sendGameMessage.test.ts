import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { sendGameMessage } from "@/game/ui/components/messages/sendGameMessage"

describe("sendGameMessage", () => {
  const TEST_FIXTURES = {
    gameId: "a1b2c3d4e5f6g7h8i9j0k1l2",
    text: "Hello",
  } as const

  let fetchMock: ReturnType<typeof vi.fn>
  let caughtError: unknown

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  describe("when the server accepts the message", () => {
    beforeEach(async () => {
      fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 202 }))
      vi.stubGlobal("fetch", fetchMock)
      await sendGameMessage(TEST_FIXTURES.gameId, TEST_FIXTURES.text)
    })

    it("posts the message to the game endpoint", () => {
      expect(fetchMock).toHaveBeenCalledWith(
        `/api/v1/games/${TEST_FIXTURES.gameId}/messages`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: TEST_FIXTURES.text }),
        }
      )
    })
  })

  describe("when the server rate limits the message", () => {
    beforeEach(async () => {
      fetchMock = vi
        .fn()
        .mockResolvedValue(
          Response.json(
            { message: "Too many requests" },
            { status: 429, headers: { "Retry-After": "4" } }
          )
        )
      vi.stubGlobal("fetch", fetchMock)
      try {
        await sendGameMessage(TEST_FIXTURES.gameId, TEST_FIXTURES.text)
      } catch (error) {
        caughtError = error
      }
    })

    it("includes the server error and retry delay", () => {
      expect(caughtError).toMatchObject({
        message: "Too many requests Try again in 4 seconds.",
      })
    })
  })

  describe("when the network request fails", () => {
    beforeEach(async () => {
      fetchMock = vi.fn().mockRejectedValue(new Error("network unavailable"))
      vi.stubGlobal("fetch", fetchMock)
      try {
        await sendGameMessage(TEST_FIXTURES.gameId, TEST_FIXTURES.text)
      } catch (error) {
        caughtError = error
      }
    })

    it("returns a connection-specific error", () => {
      expect(caughtError).toMatchObject({
        message: "The message could not be sent. Check your connection.",
      })
    })
  })
})
