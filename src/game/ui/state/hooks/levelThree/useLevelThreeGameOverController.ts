"use client"

import { useCallback, useEffect, useRef, type KeyboardEvent } from "react"
import type { CardState } from "@/contracts/game/api/data/card"
import { useLevelThreeBonus } from "@/game/ui/state/hooks/levelThree/useLevelThreeBonus"
import { levelThreeCopy } from "@/game/ui/strings/levelThree"
import { buildPlayAgainUrl } from "@/game/ui/components/levelThree/playAgainUrl"
import { useDisclosure } from "@/ui/hooks/useDisclosure"
import { useLevelThreeCards } from "@/game/ui/state/hooks/levelThree/useLevelThreeCards"
import {
  LEVEL_THREE_TABS,
  useLevelThreeTabs,
} from "@/game/ui/state/hooks/levelThree/useLevelThreeTabs"

export { LEVEL_THREE_TABS }

export function useLevelThreeGameOverController({
  gameId,
  cards,
  rematch,
}: {
  gameId: string
  cards: CardState[]
  rematch?: { gameId: string; password: string }
}) {
  const { activeTab, setActiveTab } = useLevelThreeTabs()
  const cardState = useLevelThreeCards({ gameId, cards })
  const bonusState = useLevelThreeBonus({ gameId })
  const playAgain = useDisclosure()
  const story = useDisclosure(true)
  const rematchRedirected = useRef(false)
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([])

  const registerTab = useCallback(
    (index: number, element: HTMLButtonElement | null) => {
      tabRefs.current[index] = element
    },
    []
  )

  const handleTabKeyDown = useCallback(
    (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
      let nextIndex: number | null = null
      if (event.key === "ArrowRight")
        nextIndex = (index + 1) % LEVEL_THREE_TABS.length
      if (event.key === "ArrowLeft")
        nextIndex =
          (index - 1 + LEVEL_THREE_TABS.length) % LEVEL_THREE_TABS.length
      if (event.key === "Home") nextIndex = 0
      if (event.key === "End") nextIndex = LEVEL_THREE_TABS.length - 1
      if (nextIndex === null) return

      event.preventDefault()
      setActiveTab(LEVEL_THREE_TABS[nextIndex])
      tabRefs.current[nextIndex]?.focus()
    },
    [setActiveTab]
  )

  const redirectToRematch = useCallback(
    (rematchGameId: string, password: string) => {
      if (rematchRedirected.current) return true
      const url = buildPlayAgainUrl(
        window.location.origin,
        rematchGameId,
        password
      )
      if (!url) return false

      rematchRedirected.current = true
      window.location.assign(url)
      return true
    },
    []
  )

  useEffect(() => {
    if (rematch) redirectToRematch(rematch.gameId, rematch.password)
  }, [rematch, redirectToRematch])

  return {
    activeTab: activeTab,
    setActiveTab: setActiveTab,
    registerTab,
    handleTabKeyDown,
    revealedCards: cardState.revealedCards,
    cardAnnouncement:
      activeTab === levelThreeCopy.tabs.bonusCardDelivery
        ? bonusState.announcement
        : cardState.announcement,
    bonusRevealed: bonusState.revealed,
    toggleCard: cardState.toggleCard,
    revealAll: cardState.revealAll,
    hideAll: cardState.hideAll,
    revealBonus: bonusState.reveal,
    playAgainOpen: playAgain.open,
    openPlayAgain: playAgain.show,
    closePlayAgain: playAgain.hide,
    storyVisible: story.open,
    toggleStory: story.toggle,
    redirectToRematch,
  }
}
