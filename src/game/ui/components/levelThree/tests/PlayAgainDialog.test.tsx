import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { PlayAgainDialog } from "@/game/ui/components/levelThree/screens/PlayAgainDialog"

describe("PlayAgainDialog", () => {
  const TEST_FIXTURES = {
    gameId: "aaaaaaaaaaaaaaaaaaaaaaaa",
    rematchGameId: "bbbbbbbbbbbbbbbbbbbbbbbb",
    password: "new-room-password",
  } as const

  let onCreated: ReturnType<
    typeof vi.fn<(gameId: string, password: string) => boolean>
  >
  let onClose: ReturnType<typeof vi.fn<() => void>>

  beforeEach(() => {
    onCreated = vi.fn<(gameId: string, password: string) => boolean>()
    onCreated.mockReturnValue(true)
    onClose = vi.fn<() => void>()
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  function renderDialog() {
    render(
      <PlayAgainDialog
        gameId={TEST_FIXTURES.gameId}
        onCreated={onCreated}
        onClose={onClose}
      />
    )
  }

  function enterPasswordAndSubmit(password: string = TEST_FIXTURES.password) {
    fireEvent.change(screen.getByLabelText("New room password"), {
      target: { value: password },
    })
    fireEvent.click(screen.getByRole("button", { name: "Create New Game" }))
  }

  it("posts the normalized password and reports the created game", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ gameId: TEST_FIXTURES.rematchGameId }), {
        status: 201,
        headers: { "Content-Type": "application/json" },
      })
    )
    vi.stubGlobal("fetch", fetchMock)
    renderDialog()

    enterPasswordAndSubmit(`  ${TEST_FIXTURES.password}  `)

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        `/api/v1/games/${TEST_FIXTURES.gameId}/rematch`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ password: TEST_FIXTURES.password }),
        }
      )
      expect(onCreated).toHaveBeenCalledWith(
        TEST_FIXTURES.rematchGameId,
        TEST_FIXTURES.password
      )
    })
  })

  it("keeps submission disabled for a blank password", () => {
    const fetchMock = vi.fn()
    vi.stubGlobal("fetch", fetchMock)
    renderDialog()

    expect(
      screen
        .getByRole("button", { name: "Create New Game" })
        .hasAttribute("disabled")
    ).toBe(true)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  describe("when the API rejects the request", () => {
    beforeEach(() => {
      vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValue(
          new Response(
            JSON.stringify({ message: "Could not create rematch." }),
            {
              status: 503,
              headers: { "Content-Type": "application/json" },
            }
          )
        )
      )
      renderDialog()
      enterPasswordAndSubmit()
    })

    it("shows the API message without closing", async () => {
      await waitFor(() => {
        expect(screen.getByRole("alert").textContent).toBe(
          "Could not create rematch."
        )
      })
      expect(screen.getByRole("dialog", { name: "Play Again" })).toBeTruthy()
      expect(onClose).not.toHaveBeenCalled()
    })
  })

  describe("when a success response contains malformed JSON", () => {
    beforeEach(() => {
      vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValue(
          new Response("not-json", {
            status: 201,
            headers: { "Content-Type": "application/json" },
          })
        )
      )
      renderDialog()
      enterPasswordAndSubmit()
    })

    it("shows an invalid-response error", async () => {
      await waitFor(() => {
        expect(screen.getByRole("alert").textContent).toBe(
          "The game was created, but its response was invalid."
        )
      })
      expect(onCreated).not.toHaveBeenCalled()
    })
  })

  describe("when the created game ID is invalid", () => {
    beforeEach(() => {
      onCreated.mockReturnValue(false)
      vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValue(
          new Response(JSON.stringify({ gameId: "invalid" }), {
            status: 201,
            headers: { "Content-Type": "application/json" },
          })
        )
      )
      renderDialog()
      enterPasswordAndSubmit()
    })

    it("shows an invalid-game-ID error", async () => {
      await waitFor(() => {
        expect(screen.getByRole("alert").textContent).toBe(
          "The game was created, but its ID was invalid."
        )
      })
      expect(onCreated).toHaveBeenCalledWith("invalid", TEST_FIXTURES.password)
    })
  })
})
