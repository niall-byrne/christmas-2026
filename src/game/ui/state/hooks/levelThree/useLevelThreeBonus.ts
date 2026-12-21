"use client"

import { useState } from "react"
import { gameSoundEvents } from "@/game/ui/sound/gameSoundEventGenerator"
import { levelThreeCopy } from "@/game/ui/strings/levelThree"

export function useLevelThreeBonus({ gameId }: { gameId: string }) {
  const [revealed, setRevealed] = useState(false)
  const [announcement, setAnnouncement] = useState("")

  function reveal() {
    if (!revealed) {
      setRevealed(true)
      setAnnouncement(levelThreeCopy.bonusCardWinnersAnnouncement)
      gameSoundEvents.bonusCardDelivered(gameId)
    }
  }

  return { revealed, announcement, reveal }
}
