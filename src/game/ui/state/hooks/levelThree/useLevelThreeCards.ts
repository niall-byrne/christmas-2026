"use client"

import { useState } from "react"
import type { CardState } from "@/contracts/game/api/data/card"
import { gameSoundEvents } from "@/game/ui/sound/gameSoundEventGenerator"
import { levelThreeCopy } from "@/game/ui/strings/levelThree"

export function useLevelThreeCards({
  gameId,
  cards,
}: {
  gameId: string
  cards: CardState[]
}) {
  const [revealedCards, setRevealedCards] = useState<Set<number>>(new Set())
  const [announcement, setAnnouncement] = useState("")

  function toggleCard(index: number) {
    const card = cards[index]
    const isRevealed = revealedCards.has(index)
    const next = new Set(revealedCards)

    if (isRevealed) {
      next.delete(index)
      setAnnouncement(
        levelThreeCopy.recipientHiddenAnnouncement(card.identifier)
      )
    } else {
      next.add(index)
      setAnnouncement(
        levelThreeCopy.recipientRevealedAnnouncement(card.recipient)
      )
      gameSoundEvents.cardRevealed(gameId)
    }

    setRevealedCards(next)
  }

  function revealAll() {
    setRevealedCards(new Set(cards.map((_, index) => index)))
    setAnnouncement(levelThreeCopy.allCardsRevealedAnnouncement(cards.length))
    if (cards.length > 0) gameSoundEvents.cardRevealed(gameId)
  }

  function hideAll() {
    setRevealedCards(new Set())
    setAnnouncement(levelThreeCopy.allCardsHiddenAnnouncement)
  }

  return { revealedCards, announcement, toggleCard, revealAll, hideAll }
}
