"use client"

import type { CardState } from "@/contracts/game/api/data/card"
import { useLevelThreeBonus } from "@/game/ui/state/hooks/levelThree/useLevelThreeBonus"
import { levelThreeCopy } from "@/game/ui/strings/levelThree"
import { useLevelThreeCards } from "@/game/ui/state/hooks/levelThree/useLevelThreeCards"
import {
  LEVEL_THREE_TABS,
  useLevelThreeTabs,
} from "@/game/ui/state/hooks/levelThree/useLevelThreeTabs"

export { LEVEL_THREE_TABS }
export type { LevelThreeTab } from "@/game/ui/state/hooks/levelThree/useLevelThreeTabs"

export function useLevelThreeGameOverController({
  gameId,
  cards,
}: {
  gameId: string
  cards: CardState[]
}) {
  const tabs = useLevelThreeTabs()
  const cardState = useLevelThreeCards({ gameId, cards })
  const bonusState = useLevelThreeBonus({ gameId })

  return {
    activeTab: tabs.activeTab,
    setActiveTab: tabs.setActiveTab,
    revealedCards: cardState.revealedCards,
    cardAnnouncement:
      tabs.activeTab === levelThreeCopy.tabs.bonusCardDelivery
        ? bonusState.announcement
        : cardState.announcement,
    bonusRevealed: bonusState.revealed,
    toggleCard: cardState.toggleCard,
    revealAll: cardState.revealAll,
    hideAll: cardState.hideAll,
    revealBonus: bonusState.reveal,
  }
}
