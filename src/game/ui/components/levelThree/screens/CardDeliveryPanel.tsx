import type { CardState } from "@/contracts/game/api/data/card"
import { Button } from "@/ui/components/primitives/button"
import { levelThreeCopy } from "@/game/ui/strings/levelThree"

export function CardDeliveryPanel({
  cards,
  revealedCards,
  onToggle,
  onRevealAll,
  onHideAll,
}: {
  cards: CardState[]
  revealedCards: Set<number>
  onToggle: (index: number) => void
  onRevealAll: () => void
  onHideAll: () => void
}) {
  return (
    <section aria-labelledby="card-delivery-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="card-delivery-heading" className="text-2xl font-black">
          {levelThreeCopy.cardDeliveryTitle}
        </h2>
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={onRevealAll}>
            {levelThreeCopy.revealAll}
          </Button>
          <Button type="button" variant="outline" onClick={onHideAll}>
            {levelThreeCopy.hideAll}
          </Button>
        </div>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {cards.map((card, index) => {
          const revealed = revealedCards.has(index)
          return (
            <button
              key={`${card.identifier}-${index}`}
              type="button"
              onClick={() => onToggle(index)}
              aria-label={
                revealed
                  ? levelThreeCopy.hideCardLabel(card.recipient)
                  : levelThreeCopy.revealCardLabel(card.identifier)
              }
              aria-pressed={revealed}
              className="min-h-36 rounded-lg border-2 border-zinc-950 bg-white p-5 text-left text-zinc-950 outline-none focus-visible:ring-3 focus-visible:ring-ring"
            >
              <span className="block text-sm font-black uppercase">
                {revealed
                  ? levelThreeCopy.recipientFace
                  : levelThreeCopy.hintFace}
              </span>
              <span className="mt-2 block text-xl font-black">
                {revealed ? card.recipient : card.identifier}
              </span>
              <span className="mt-4 inline-flex rounded-md border-2 border-zinc-950 bg-zinc-950 px-2 py-1 text-xs font-black text-white">
                {revealed
                  ? levelThreeCopy.showHintAction
                  : levelThreeCopy.revealRecipientAction}{" "}
              </span>
            </button>
          )
        })}
      </div>
    </section>
  )
}
