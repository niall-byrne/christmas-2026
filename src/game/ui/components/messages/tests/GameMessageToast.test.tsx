import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  type Mock,
  vi,
} from "vitest"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { GameMessageToast } from "@/game/ui/components/messages/GameMessageToast"
import type { GameMessage } from "@/game/ui/state/gameMessageState"

describe("GameMessageToast", () => {
  const TEST_FIXTURES = {
    message: {
      id: "123e4567-e89b-12d3-a456-426614174000",
      gameId: "a1b2c3d4e5f6g7h8i9j0k1l2",
      sender: {
        id: "b2c3d4e5f6g7h8i9j0k1l2a1",
        name: "Alice",
        teamId: null,
        teamName: null,
        teamColor: null,
      },
      text: "Hello",
      sentAt: "2026-11-14T12:00:00.000Z",
    } satisfies GameMessage,
    systemMessage: {
      kind: "system",
      id: "system:2",
      gameId: "a1b2c3d4e5f6g7h8i9j0k1l2",
      text: "The game has started.",
    } satisfies GameMessage,
  } as const

  let onDismiss: Mock<(messageId: string) => void>

  beforeEach(() => {
    onDismiss = vi.fn<(messageId: string) => void>()
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  describe("when rendered", () => {
    beforeEach(() => {
      render(
        <ol>
          <GameMessageToast
            message={TEST_FIXTURES.message}
            onDismiss={onDismiss}
          />
        </ol>
      )
    })

    it("displays the sender and message text", () => {
      expect(screen.getByText("Alice")).toBeTruthy()
      expect(screen.getByText("Hello")).toBeTruthy()
    })
  })

  describe("when rendering a system message", () => {
    beforeEach(() => {
      render(
        <ol>
          <GameMessageToast
            message={TEST_FIXTURES.systemMessage}
            onDismiss={onDismiss}
          />
        </ol>
      )
    })

    it("labels the sender as a game update", () => {
      expect(screen.getByText("Game update")).toBeTruthy()
      expect(screen.getByText("The game has started.")).toBeTruthy()
      expect(
        screen.getByRole("button", { name: "Dismiss message from Game update" })
      ).toBeTruthy()
    })
  })

  describe("when its dismiss button is activated", () => {
    beforeEach(() => {
      render(
        <ol>
          <GameMessageToast
            message={TEST_FIXTURES.message}
            onDismiss={onDismiss}
          />
        </ol>
      )
      fireEvent.click(
        screen.getByRole("button", { name: "Dismiss message from Alice" })
      )
    })

    it("requests dismissal of its message", () => {
      expect(onDismiss).toHaveBeenCalledWith(TEST_FIXTURES.message.id)
    })
  })

  describe("when its dismissal timer expires", () => {
    beforeEach(() => {
      vi.useFakeTimers()
      render(
        <ol>
          <GameMessageToast
            message={TEST_FIXTURES.message}
            onDismiss={onDismiss}
          />
        </ol>
      )
      act(() => {
        vi.advanceTimersByTime(3_000)
      })
    })

    it("requests dismissal of its message", () => {
      expect(onDismiss).toHaveBeenCalledWith(TEST_FIXTURES.message.id)
    })
  })
})
