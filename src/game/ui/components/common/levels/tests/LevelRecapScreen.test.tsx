import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { LevelRecapScreen } from "@/game/ui/components/common/levels/LevelRecapScreen"

describe("LevelRecapScreen", () => {
  afterEach(cleanup)

  describe("when Done is selected", () => {
    let onDone: () => void

    beforeEach(() => {
      onDone = vi.fn()
      render(
        <LevelRecapScreen
          title="Test level"
          recapTitle="Recap"
          teamScoreLabel="Team score"
          teamScore={42}
          statusItems={<p>Status</p>}
          playerRowsTitle="Players"
          playerRows={<p>Player rows</p>}
          doneLabel="Done"
          workingLabel="Advancing"
          inFlight={false}
          mutationError={null}
          onDone={onDone}
        />
      )
      fireEvent.click(screen.getByRole("button", { name: "Done" }))
    })

    it("shows team score", () => {
      expect(screen.getByText("42")).toBeTruthy()
    })

    it("fixes the Done action above the mobile safe area", () => {
      const action = screen.getByRole("button", {
        name: "Waiting for all players...",
      })
      expect(action.parentElement?.className).toContain("fixed")
      expect(action.parentElement?.className).toContain(
        "safe-area-inset-bottom"
      )
    })

    it("forwards the Done action", () => {
      expect(onDone).toHaveBeenCalledOnce()
    })
  })

  describe("when advancing returns a mutation error", () => {
    beforeEach(() => {
      render(
        <LevelRecapScreen
          title="Test level"
          recapTitle="Recap"
          teamScoreLabel="Team score"
          teamScore={42}
          statusItems={<p>Status</p>}
          playerRowsTitle="Players"
          playerRows={<p>Player rows</p>}
          doneLabel="Done"
          workingLabel="Advancing"
          inFlight={false}
          mutationError="Cannot advance"
          onDone={vi.fn()}
        />
      )
    })

    it("renders the inline mutation error", () => {
      expect(screen.getByRole("alert").textContent).toContain("Cannot advance")
    })
  })
})
