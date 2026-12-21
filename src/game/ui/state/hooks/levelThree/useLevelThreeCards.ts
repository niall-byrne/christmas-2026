"use client"

import { useRef, useState } from "react"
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
  const revealedCardsRef = useRef<Set<number>>(new Set())
  const [announcement, setAnnouncement] = useState("")

  function toggleCard(index: number) {
    const card = cards[index]
    const isRevealed = revealedCardsRef.current.has(index)
    const next = new Set(revealedCardsRef.current)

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

    revealedCardsRef.current = next
    setRevealedCards(next)
  }

  function revealAll() {
    const next = new Set(cards.map((_, index) => index))
    revealedCardsRef.current = next
    setRevealedCards(next)
    setAnnouncement(levelThreeCopy.allCardsRevealedAnnouncement(cards.length))
    if (cards.length > 0) gameSoundEvents.cardRevealed(gameId)
  }

  function hideAll() {
    revealedCardsRef.current = new Set()
    setRevealedCards(revealedCardsRef.current)
    setAnnouncement(levelThreeCopy.allCardsHiddenAnnouncement)
  }

  return { revealedCards, announcement, toggleCard, revealAll, hideAll }
}
