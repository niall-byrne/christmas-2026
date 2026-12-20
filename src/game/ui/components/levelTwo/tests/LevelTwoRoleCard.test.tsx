import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { LevelTwoRole } from "@/contracts/game/api/data/levelTwo"
import { LevelTwoRoleCard } from "@/game/ui/components/levelTwo/LevelTwoRoleCard"

describe("LevelTwoRoleCard", () => {
  let onSwitch: ReturnType<typeof vi.fn<(role: LevelTwoRole) => void>>

  afterEach(cleanup)

  describe("when the opposite role slot is open", () => {
    beforeEach(() => {
      onSwitch = vi.fn<(role: LevelTwoRole) => void>()

      render(
        <LevelTwoRoleCard
          role={LevelTwoRole.PLANTER}
          slotPlayerId="alice"
          oppositeSlotPlayerId={null}
          currentPlayerId="alice"
          teammateName={null}
          inFlight={false}
          onSelect={vi.fn()}
          onDeselect={vi.fn()}
          onSwitch={onSwitch}
        />
      )

      fireEvent.click(screen.getByRole("button", { name: "Switch Role" }))
    })

    it("offers a direct switch", () => {
      expect(onSwitch).toHaveBeenCalledWith(LevelTwoRole.DECORATOR)
    })

    it("uses bottom-aligned role actions", () => {
      const article = screen
        .getByRole("heading", { name: "Planter" })
        .closest("article")
      expect(article?.className).toContain("h-full")
      expect(
        screen.getByRole("button", { name: "Deselect Role" }).parentElement
          ?.className
      ).toContain("mt-auto")
    })
  })
})
