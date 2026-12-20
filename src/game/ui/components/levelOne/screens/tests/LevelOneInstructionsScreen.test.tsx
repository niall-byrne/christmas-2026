import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { LevelOneInstructionsScreen } from "@/game/ui/components/levelOne/screens/LevelOneInstructionsScreen"

describe("LevelOneInstructionsScreen", () => {
  afterEach(cleanup)

  describe("when Ready is selected", () => {
    let onReady: () => void

    beforeEach(() => {
      onReady = vi.fn()
      render(
        <LevelOneInstructionsScreen
          ready={false}
          inFlight={false}
          mutationError={null}
          onReady={onReady}
          onWait={vi.fn()}
        />
      )
      fireEvent.click(screen.getByRole("button", { name: "Ready" }))
    })

    it("calls the Ready action", () => {
      expect(onReady).toHaveBeenCalledOnce()
    })

    it("shows Level 1 in the header", () => {
      expect(screen.getByRole("heading", { name: "Level 1" })).toBeTruthy()
    })
  })

  describe("when waiting is selected", () => {
    let onWait: () => void

    beforeEach(() => {
      onWait = vi.fn()
      const view = render(
        <LevelOneInstructionsScreen
          ready
          inFlight={false}
          mutationError={null}
          onReady={vi.fn()}
          onWait={onWait}
        />
      )
      fireEvent.click(screen.getByRole("button", { name: "I'm not ready!" }))
      void view
    })

    it("calls the Wait action", () => {
      expect(onWait).toHaveBeenCalledOnce()
    })
  })

  describe("when readiness returns a mutation error", () => {
    beforeEach(() => {
      render(
        <LevelOneInstructionsScreen
          ready={false}
          inFlight={false}
          mutationError="The round cannot start yet"
          onReady={vi.fn()}
          onWait={vi.fn()}
        />
      )
    })

    it("renders the error inline", () => {
      expect(screen.getByRole("alert").textContent).toContain(
        "The round cannot start yet"
      )
    })
  })
})
