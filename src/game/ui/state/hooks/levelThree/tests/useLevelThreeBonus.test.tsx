import { act, cleanup, renderHook } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { useLevelThreeBonus } from "@/game/ui/state/hooks/levelThree/useLevelThreeBonus"

const bonusCardDeliveredMock = vi.hoisted(() => vi.fn())

vi.mock("@/game/ui/sound/gameSoundEventGenerator", () => ({
  gameSoundEvents: { bonusCardDelivered: bonusCardDeliveredMock },
}))

describe("useLevelThreeBonus", () => {
  afterEach(() => {
    cleanup()
    bonusCardDeliveredMock.mockReset()
  })

  it("starts unrevealed", () => {
    const { result } = renderHook(() =>
      useLevelThreeBonus({ gameId: "a1b2c3d4e5f6g7h8i9j0k1l2" })
    )

    expect(result.current.revealed).toBe(false)
  })

  it("reveals once and publishes the bonus sound once", () => {
    const { result } = renderHook(() =>
      useLevelThreeBonus({ gameId: "a1b2c3d4e5f6g7h8i9j0k1l2" })
    )

    act(() => result.current.reveal())
    act(() => result.current.reveal())

    expect(result.current.revealed).toBe(true)
    expect(result.current.announcement).toBe("Bonus card winners revealed")
    expect(bonusCardDeliveredMock).toHaveBeenCalledOnce()
  })
})
