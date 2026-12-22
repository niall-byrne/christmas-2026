import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { LevelInstructionsScreen } from "@/game/ui/components/common/levels/LevelInstructionsScreen"

describe("LevelInstructionsScreen", () => {
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  describe("when ready is false", () => {
    let onReady: () => void

    beforeEach(() => {
      onReady = vi.fn()
      render(
        <LevelInstructionsScreen
          title="Test level"
          instructionsTitle="Instructions"
          instructionsLabel="Test instructions"
          ready={false}
          inFlight={false}
          mutationError={null}
          readyLabel="Ready"
          waitingLabel="Wait"
          workingLabel="Working"
          waitingForPlayersLabel="Waiting for other players..."
          countdownPrefix="Game starts in"
          countdownSecondsLabel="seconds"
          countdownAnnouncement={(seconds) =>
            `Game starts in ${seconds} seconds.`
          }
          onReady={onReady}
          onWait={vi.fn()}
        >
          <p>Test rule</p>
        </LevelInstructionsScreen>
      )
      fireEvent.click(screen.getByRole("button", { name: "Ready" }))
    })

    it("renders the Ready action", () => {
      expect(screen.getByRole("button", { name: "Ready" })).toBeTruthy()
    })

    it("caps the instructions scroll area below half the viewport", () => {
      expect(
        screen.getByRole("region", { name: "Test instructions" }).style
          .maxHeight
      ).toBe("36dvh")
    })

    it("forwards Ready selection", () => {
      expect(onReady).toHaveBeenCalledOnce()
    })

    it("styles the Ready action as green", () => {
      expect(screen.getByRole("button", { name: "Ready" }).className).toContain(
        "bg-emerald-50"
      )
    })
  })

  describe("when ready is true", () => {
    let onWait: () => void

    beforeEach(() => {
      vi.useFakeTimers()
      vi.setSystemTime(new Date("2026-12-12T12:00:00.000Z"))
      onWait = vi.fn()
      Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
        configurable: true,
        value: vi.fn(),
      })
      render(
        <LevelInstructionsScreen
          title="Test level"
          instructionsTitle="Instructions"
          instructionsLabel="Test instructions"
          ready
          inFlight={false}
          mutationError={null}
          readyLabel="Ready"
          waitingLabel="I'm not ready!"
          workingLabel="Working"
          waitingForPlayersLabel="Waiting for other players..."
          countdownPrefix="Game starts in"
          countdownSecondsLabel="seconds"
          countdownAnnouncement={(seconds) =>
            `Game starts in ${seconds} seconds.`
          }
          countdownEndsAt="2026-12-12T12:00:15.000Z"
          onReady={vi.fn()}
          onWait={onWait}
        >
          <p>Test rule</p>
        </LevelInstructionsScreen>
      )
      fireEvent.click(screen.getByRole("button", { name: "I'm not ready!" }))
    })

    it("shows the 15-second lobby-style countdown", () => {
      expect(screen.getByText("Game starts in")).toBeTruthy()
      expect(screen.getByText("15")).toBeTruthy()
    })

    it("scrolls the section when the countdown starts", () => {
      expect(HTMLElement.prototype.scrollIntoView).toHaveBeenCalledWith({
        block: "end",
        behavior: "smooth",
      })
    })

    it("renders and forwards the Wait action", () => {
      expect(onWait).toHaveBeenCalledOnce()
    })

    it("styles the Wait action as a visible light-red button", () => {
      expect(
        screen.getByRole("button", { name: "I'm not ready!" }).className
      ).toContain("bg-red-50")
    })
  })

  describe("while readiness is in flight", () => {
    beforeEach(() => {
      render(
        <LevelInstructionsScreen
          title="Test level"
          instructionsTitle="Instructions"
          instructionsLabel="Test instructions"
          ready={false}
          inFlight
          mutationError={null}
          readyLabel="Ready"
          waitingLabel="Wait"
          workingLabel="Working"
          waitingForPlayersLabel="Waiting for other players..."
          countdownPrefix="Game starts in"
          countdownSecondsLabel="seconds"
          countdownAnnouncement={(seconds) =>
            `Game starts in ${seconds} seconds.`
          }
          onReady={vi.fn()}
          onWait={vi.fn()}
        >
          <p>Test rule</p>
        </LevelInstructionsScreen>
      )
    })

    it("shows working copy and disables the Ready action", () => {
      const workingButton = screen.getByRole("button", { name: "Working" })
      expect(workingButton).toBeTruthy()
      expect((workingButton as HTMLButtonElement).disabled).toBe(true)
    })
  })

  describe("when a confirmed player is canceling readiness in flight", () => {
    beforeEach(() => {
      render(
        <LevelInstructionsScreen
          title="Test level"
          instructionsTitle="Instructions"
          instructionsLabel="Test instructions"
          ready
          inFlight
          mutationError={null}
          readyLabel="Ready"
          waitingLabel="Wait"
          workingLabel="Working"
          waitingForPlayersLabel="Waiting for other players..."
          countdownPrefix="Game starts in"
          countdownSecondsLabel="seconds"
          countdownAnnouncement={(seconds) =>
            `Game starts in ${seconds} seconds.`
          }
          onReady={vi.fn()}
          onWait={vi.fn()}
        >
          <p>Test rule</p>
        </LevelInstructionsScreen>
      )
    })

    it("shows working copy instead of Wait", () => {
      expect(screen.getByRole("button", { name: "Working" })).toBeTruthy()
    })
  })

  describe("when instructions are rendered", () => {
    beforeEach(() => {
      render(
        <LevelInstructionsScreen
          title="Test level"
          instructionsTitle="Instructions"
          instructionsLabel="Test instructions"
          ready={false}
          inFlight={false}
          mutationError={null}
          readyLabel="Ready"
          waitingLabel="Wait"
          workingLabel="Working"
          waitingForPlayersLabel="Waiting for other players..."
          countdownPrefix="Game starts in"
          countdownSecondsLabel="seconds"
          countdownAnnouncement={(seconds) =>
            `Game starts in ${seconds} seconds.`
          }
          onReady={vi.fn()}
          onWait={vi.fn()}
        >
          <p>Test rule</p>
        </LevelInstructionsScreen>
      )
    })

    it("exposes instructions as a labeled scroll region", () => {
      expect(
        screen.getByRole("region", { name: "Test instructions" })
      ).toBeTruthy()
    })
  })

  describe("when an inline mutation error exists", () => {
    beforeEach(() => {
      render(
        <LevelInstructionsScreen
          title="Test level"
          instructionsTitle="Instructions"
          instructionsLabel="Test instructions"
          ready={false}
          inFlight={false}
          mutationError="Cannot start"
          readyLabel="Ready"
          waitingLabel="Wait"
          workingLabel="Working"
          waitingForPlayersLabel="Waiting for other players..."
          countdownPrefix="Game starts in"
          countdownSecondsLabel="seconds"
          countdownAnnouncement={(seconds) =>
            `Game starts in ${seconds} seconds.`
          }
          onReady={vi.fn()}
          onWait={vi.fn()}
        >
          <p>Test rule</p>
        </LevelInstructionsScreen>
      )
    })

    it("renders the mutation error", () => {
      expect(screen.getByRole("alert").textContent).toContain("Cannot start")
    })
  })
})
