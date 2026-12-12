import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { GameMessageToastStack } from "@/game/ui/components/messages/GameMessageToastStack"
import { gameMessageState } from "@/game/ui/state/gameMessageState"
import type { GameMessageSentEvent } from "@/schemas/game/redis/gameStateEvent"

vi.mock("@/game/ui/client/subscription", () => ({
  subscribeToGameState: vi.fn(() => vi.fn()),
}))

describe("GameMessageToastStack", () => {
  const TEST_FIXTURES = {
    gameId: "a1b2c3d4e5f6g7h8i9j0k1l2",
    message: {
      id: "123e4567-e89b-12d3-a456-426614174000",
      gameId: "a1b2c3d4e5f6g7h8i9j0k1l2",
      sender: {
        id: "b2c3d4e5f6g7h8i9j0k1l2a1",
        name: "Alice",
        teamId: "c3d4e5f6g7h8i9j0k1l2a1b2",
        teamName: "Team One",
        teamColor: "#123456",
      },
      text: "Hello from Alice",
      sentAt: "2026-11-14T12:00:00.000Z",
    } satisfies GameMessageSentEvent["data"],
  } as const

  afterEach(() => {
    cleanup()
    gameMessageState.clear(TEST_FIXTURES.gameId)
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  describe("when a message arrives", () => {
    beforeEach(() => {
      gameMessageState.addMessage(TEST_FIXTURES.gameId, TEST_FIXTURES.message)
      render(<GameMessageToastStack gameId={TEST_FIXTURES.gameId} />)
    })

    it("renders sender, team, and message content", () => {
      expect(screen.getByText("Alice")).toBeTruthy()
      expect(
        screen.getByText(
          (_, element) =>
            element?.tagName === "SPAN" &&
            element.textContent?.includes("Team One")
        )
      ).toBeTruthy()
      expect(screen.getByText("Hello from Alice")).toBeTruthy()
    })

    it("announces the toast politely", () => {
      expect(screen.getByRole("list").getAttribute("aria-live")).toBe("polite")
    })

    it("uses responsive, viewport-relative toast positioning", () => {
      const stack = screen.getByLabelText("Game messages")
      expect(stack.className).toBe("game-message-toast-stack")
      expect(screen.getByRole("list").className).toBe("game-message-toast-list")
    })
  })

  describe("when the dismiss button is activated", () => {
    beforeEach(() => {
      gameMessageState.addMessage(TEST_FIXTURES.gameId, TEST_FIXTURES.message)
      render(<GameMessageToastStack gameId={TEST_FIXTURES.gameId} />)
      fireEvent.click(
        screen.getByRole("button", {
          name: "Dismiss message from Alice",
        })
      )
    })

    it("removes the selected toast", () => {
      expect(screen.queryByText("Hello from Alice")).toBeNull()
    })
  })

  describe("when the three-second dismissal timer expires", () => {
    beforeEach(() => {
      vi.useFakeTimers()
      gameMessageState.addMessage(TEST_FIXTURES.gameId, TEST_FIXTURES.message)
      render(<GameMessageToastStack gameId={TEST_FIXTURES.gameId} />)
      act(() => {
        vi.advanceTimersByTime(3_000)
      })
    })

    it("removes the toast", () => {
      expect(screen.queryByText("Hello from Alice")).toBeNull()
    })
  })

  describe("when the toast is focused during its dismissal timer", () => {
    beforeEach(() => {
      vi.useFakeTimers()
      gameMessageState.addMessage(TEST_FIXTURES.gameId, TEST_FIXTURES.message)
      render(<GameMessageToastStack gameId={TEST_FIXTURES.gameId} />)
      fireEvent.focus(
        screen.getByRole("button", {
          name: "Dismiss message from Alice",
        })
      )
      act(() => {
        vi.advanceTimersByTime(3_000)
      })
    })

    it("keeps the toast visible while focused", () => {
      expect(screen.getByText("Hello from Alice")).toBeTruthy()
    })
  })
})
