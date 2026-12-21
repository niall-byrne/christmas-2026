import { act, cleanup, renderHook } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { useLevelThreeCards } from "@/game/ui/state/hooks/levelThree/useLevelThreeCards"

const cardRevealedMock = vi.hoisted(() => vi.fn())

vi.mock("@/game/ui/sound/gameSoundEventGenerator", () => ({
  gameSoundEvents: { cardRevealed: cardRevealedMock },
}))

describe("useLevelThreeCards", () => {
  const TEST_FIXTURES = {
    gameId: "a1b2c3d4e5f6g7h8i9j0k1l2",
    cards: [
      { recipient: "Alex", identifier: "A bright star" },
      { recipient: "Sam", identifier: "A snowy hill" },
    ],
  } as const

  afterEach(() => {
    cleanup()
    cardRevealedMock.mockReset()
  })

  it("starts every card hidden", () => {
    const { result } = renderHook(() =>
      useLevelThreeCards({
        gameId: TEST_FIXTURES.gameId,
        cards: [...TEST_FIXTURES.cards],
      })
    )

    expect(result.current.revealedCards.size).toBe(0)
  })

  it("reveals and hides an individual card", () => {
    const { result } = renderHook(() =>
      useLevelThreeCards({
        gameId: TEST_FIXTURES.gameId,
        cards: [...TEST_FIXTURES.cards],
      })
    )

    act(() => result.current.toggleCard(0))
    expect(result.current.revealedCards.has(0)).toBe(true)
    expect(result.current.announcement).toBe("Recipient revealed: Alex")
    expect(cardRevealedMock).toHaveBeenCalledOnce()

    act(() => result.current.toggleCard(0))
    expect(result.current.revealedCards.has(0)).toBe(false)
  })

  it("reveals every card once and hides every card", () => {
    const { result } = renderHook(() =>
      useLevelThreeCards({
        gameId: TEST_FIXTURES.gameId,
        cards: [...TEST_FIXTURES.cards],
      })
    )

    act(() => result.current.revealAll())
    expect([...result.current.revealedCards].sort()).toEqual([0, 1])
    expect(cardRevealedMock).toHaveBeenCalledOnce()

    act(() => result.current.hideAll())
    expect(result.current.revealedCards.size).toBe(0)
  })
})
