import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { LevelInstructionsScreen } from "@/game/ui/components/common/levels/LevelInstructionsScreen"

describe("LevelInstructionsScreen", () => {
  afterEach(cleanup)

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
          onReady={onReady}
          onWait={vi.fn()}
        >
          <p>Test rule</p>
        </LevelInstructionsScreen>
      )
    })

    it("renders the Ready action", () => {
      expect(screen.getByRole("button", { name: "Ready" })).toBeTruthy()
    })

    it("forwards Ready selection", () => {
      fireEvent.click(screen.getByRole("button", { name: "Ready" }))
      expect(onReady).toHaveBeenCalledOnce()
    })
  })

  describe("when ready is true", () => {
    let onWait: () => void

    beforeEach(() => {
      onWait = vi.fn()
      render(
        <LevelInstructionsScreen
          title="Test level"
          instructionsTitle="Instructions"
          instructionsLabel="Test instructions"
          ready
          inFlight={false}
          mutationError={null}
          readyLabel="Ready"
          waitingLabel="Wait"
          workingLabel="Working"
          onReady={vi.fn()}
          onWait={onWait}
        >
          <p>Test rule</p>
        </LevelInstructionsScreen>
      )
    })

    it("renders and forwards the Wait action", () => {
      fireEvent.click(screen.getByRole("button", { name: "Wait" }))
      expect(onWait).toHaveBeenCalledOnce()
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

  it("exposes instructions as a labeled scroll region", () => {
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
        onReady={vi.fn()}
        onWait={vi.fn()}
      >
        <p>Test rule</p>
      </LevelInstructionsScreen>
    )

    expect(
      screen.getByRole("region", { name: "Test instructions" })
    ).toBeTruthy()
  })

  it("renders inline mutation errors", () => {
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
        onReady={vi.fn()}
        onWait={vi.fn()}
      >
        <p>Test rule</p>
      </LevelInstructionsScreen>
    )

    expect(screen.getByRole("alert").textContent).toContain("Cannot start")
  })
})
