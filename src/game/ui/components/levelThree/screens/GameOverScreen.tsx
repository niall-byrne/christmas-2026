"use client"

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from "react"
import type { GameReadResponse } from "@/contracts/game/api/data/game"
import { GameScreenShell } from "@/game/ui/components/common/GameScreenShell"
import { GameMessagingPanel } from "@/game/ui/components/common/GameMessagingPanel"
import {
  LEVEL_THREE_TABS,
  type LevelThreeTab,
  useLevelThreeGameOverController,
} from "@/game/ui/state/hooks/levelThree/useLevelThreeGameOverController"
import { TeamScoresPanel } from "@/game/ui/components/levelThree/screens/TeamScoresPanel"
import { CardDeliveryPanel } from "@/game/ui/components/levelThree/screens/CardDeliveryPanel"
import { BonusCardDeliveryPanel } from "@/game/ui/components/levelThree/screens/BonusCardDeliveryPanel"
import { levelThreeCopy } from "@/game/ui/strings/levelThree"
import { Button } from "@/ui/components/primitives/button"
import { PlayAgainDialog } from "@/game/ui/components/levelThree/screens/PlayAgainDialog"
import { buildPlayAgainUrl } from "@/game/ui/components/levelThree/playAgainUrl"

export function GameOverScreen({
  gameId,
  snapshot,
  hasPlayerIdentity,
  identityLabel,
}: {
  gameId: string
  snapshot: GameReadResponse
  hasPlayerIdentity: boolean
  identityLabel?: string
}) {
  const completion =
    snapshot.game.currentLevel === 3 ? snapshot.game.completion : null
  const controller = useLevelThreeGameOverController({
    gameId,
    cards: completion?.cards ?? [],
  })
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([])
  const rematchRedirected = useRef(false)
  const [playAgainOpen, setPlayAgainOpen] = useState(false)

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
    const rematch = completion?.rematch
    if (rematch) redirectToRematch(rematch.gameId, rematch.password)
  }, [completion, redirectToRematch])

  if (!completion) return null

  function selectTab(tab: LevelThreeTab) {
    controller.setActiveTab(tab)
  }

  function handleTabKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    index: number
  ) {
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
    selectTab(LEVEL_THREE_TABS[nextIndex])
    tabRefs.current[nextIndex]?.focus()
  }

  return (
    <GameScreenShell title={levelThreeCopy.title} identityLabel={identityLabel}>
      <section aria-label={levelThreeCopy.finaleLabel}>
        <p className="mb-5 text-base leading-relaxed font-semibold">
          {levelThreeCopy.finaleIntro}
        </p>
        <div className="mb-5 flex justify-end">
          <Button
            type="button"
            className="min-h-12"
            onClick={() => setPlayAgainOpen(true)}
          >
            {levelThreeCopy.playAgain}
          </Button>
        </div>
        <div
          role="tablist"
          aria-label={levelThreeCopy.tabListLabel}
          className="grid grid-cols-1 gap-2 border-b-2 pb-3 sm:grid-cols-3"
        >
          {LEVEL_THREE_TABS.map((tab, index) => (
            <button
              key={tab}
              ref={(element) => {
                tabRefs.current[index] = element
              }}
              type="button"
              role="tab"
              id={`game-over-tab-${index}`}
              aria-controls={`game-over-panel-${index}`}
              aria-selected={controller.activeTab === tab}
              tabIndex={controller.activeTab === tab ? 0 : -1}
              onClick={() => selectTab(tab)}
              onKeyDown={(event) => handleTabKeyDown(event, index)}
              className="min-h-12 rounded-lg border-2 px-4 py-3 text-base font-black outline-none focus-visible:ring-3 focus-visible:ring-ring aria-selected:border-foreground aria-selected:bg-foreground aria-selected:text-background"
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="pt-5">
          {LEVEL_THREE_TABS.map((tab, index) => (
            <div
              key={tab}
              role="tabpanel"
              id={`game-over-panel-${index}`}
              aria-labelledby={`game-over-tab-${index}`}
              hidden={controller.activeTab !== tab}
            >
              {tab === levelThreeCopy.tabs.teamScores && (
                <TeamScoresPanel snapshot={snapshot} />
              )}
              {tab === levelThreeCopy.tabs.cardDelivery && (
                <CardDeliveryPanel
                  cards={completion.cards}
                  revealedCards={controller.revealedCards}
                  onToggle={controller.toggleCard}
                  onRevealAll={controller.revealAll}
                  onHideAll={controller.hideAll}
                />
              )}
              {tab === levelThreeCopy.tabs.bonusCardDelivery && (
                <BonusCardDeliveryPanel
                  snapshot={snapshot}
                  bonusCard={completion.bonusCard}
                  revealed={controller.bonusRevealed}
                  onReveal={controller.revealBonus}
                />
              )}
            </div>
          ))}
        </div>
        <p
          className="sr-only"
          role="status"
          aria-live="polite"
          aria-atomic="true"
        >
          {controller.cardAnnouncement}
        </p>
      </section>
      {playAgainOpen && (
        <PlayAgainDialog
          gameId={gameId}
          onCreated={redirectToRematch}
          onClose={() => setPlayAgainOpen(false)}
        />
      )}
      <GameMessagingPanel
        gameId={gameId}
        hasPlayerIdentity={hasPlayerIdentity}
      />
    </GameScreenShell>
  )
}
