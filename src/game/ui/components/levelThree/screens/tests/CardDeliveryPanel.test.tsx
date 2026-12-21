import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { CardDeliveryPanel } from "@/game/ui/components/levelThree/screens/CardDeliveryPanel"

describe("CardDeliveryPanel", () => {
  const TEST_FIXTURES = {
    cards: [
      { recipient: "Alex", identifier: "A bright star" },
      { recipient: "Sam", identifier: "A snowy hill" },
    ],
  } as const

  afterEach(cleanup)

  it("starts every card on the hint face", () => {
    render(
      <CardDeliveryPanel
        cards={[...TEST_FIXTURES.cards]}
        revealedCards={new Set()}
        onToggle={vi.fn()}
        onRevealAll={vi.fn()}
        onHideAll={vi.fn()}
      />
    )

    const card = screen.getByRole("button", {
      name: "Reveal recipient for hint: A bright star",
    })
    expect(card).toBeTruthy()
    expect(card.className).toContain("bg-white")
    expect(card.className).toContain("text-zinc-950")
    expect(card.textContent).toContain("Click to show recipient")
    expect(
      screen.getByRole("button", {
        name: "Reveal recipient for hint: A snowy hill",
      })
    ).toBeTruthy()
  })

  it("dispatches toggle, Reveal All, and Hide All actions", () => {
    const onToggle = vi.fn()
    const onRevealAll = vi.fn()
    const onHideAll = vi.fn()
    render(
      <CardDeliveryPanel
        cards={[...TEST_FIXTURES.cards]}
        revealedCards={new Set([0])}
        onToggle={onToggle}
        onRevealAll={onRevealAll}
        onHideAll={onHideAll}
      />
    )

    fireEvent.click(
      screen.getByRole("button", { name: "Hide recipient for Alex" })
    )
    fireEvent.click(screen.getByRole("button", { name: "Reveal All" }))
    fireEvent.click(screen.getByRole("button", { name: "Hide All" }))

    expect(onToggle).toHaveBeenCalledWith(0)
    expect(onRevealAll).toHaveBeenCalledOnce()
    expect(onHideAll).toHaveBeenCalledOnce()
  })

  it("uses native keyboard-operable buttons with visible focus styling", () => {
    render(
      <CardDeliveryPanel
        cards={[...TEST_FIXTURES.cards]}
        revealedCards={new Set()}
        onToggle={vi.fn()}
        onRevealAll={vi.fn()}
        onHideAll={vi.fn()}
      />
    )

    const cardButton = screen.getByRole("button", {
      name: "Reveal recipient for hint: A bright star",
    }) as HTMLButtonElement
    expect(cardButton.tagName).toBe("BUTTON")
    expect(cardButton.tabIndex).toBe(0)
    expect(cardButton.className).toContain("focus-visible:ring-3")
  })

  it("renders revealed cards with recipient faces and accessible hide labels", () => {
    render(
      <CardDeliveryPanel
        cards={[...TEST_FIXTURES.cards]}
        revealedCards={new Set([0, 1])}
        onToggle={vi.fn()}
        onRevealAll={vi.fn()}
        onHideAll={vi.fn()}
      />
    )

    expect(
      screen.getByRole("button", { name: "Hide recipient for Alex" })
    ).toBeTruthy()
    expect(
      screen.getByRole("button", { name: "Hide recipient for Sam" })
    ).toBeTruthy()
  })
})
