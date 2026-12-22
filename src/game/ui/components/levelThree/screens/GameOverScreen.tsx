"use client"

import type { GameReadResponse } from "@/contracts/game/api/data/game"
import { GameScreenShell } from "@/game/ui/components/common/GameScreenShell"
import { GameMessagingPanel } from "@/game/ui/components/common/GameMessagingPanel"
import {
  LEVEL_THREE_TABS,
  useLevelThreeGameOverController,
} from "@/game/ui/state/hooks/levelThree/useLevelThreeGameOverController"
import { TeamScoresPanel } from "@/game/ui/components/levelThree/screens/TeamScoresPanel"
import { CardDeliveryPanel } from "@/game/ui/components/levelThree/screens/CardDeliveryPanel"
import { BonusCardDeliveryPanel } from "@/game/ui/components/levelThree/screens/BonusCardDeliveryPanel"
import { levelThreeCopy } from "@/game/ui/strings/levelThree"
import { Button } from "@/ui/components/primitives/button"
import { PlayAgainDialog } from "@/game/ui/components/levelThree/screens/PlayAgainDialog"
import { GameConfirmationDialog } from "@/game/ui/components/common/GameConfirmationDialog"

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
    rematch: completion?.rematch,
    rematchRevision: snapshot.game.revision,
  })
  if (!completion) return null

  return (
    <GameScreenShell
      title={levelThreeCopy.title}
      identityLabel={identityLabel}
      menuActions={
        <Button
          type="button"
          size="sm"
          className="min-h-11 px-3"
          onClick={controller.openPlayAgain}
        >
          {levelThreeCopy.playAgain}
        </Button>
      }
    >
      <section aria-label={levelThreeCopy.finaleLabel}>
        <div className="mb-4 rounded-lg border-2 p-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-black">Game recap</h2>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-10 shrink-0"
              aria-expanded={controller.storyVisible}
              aria-controls="game-recap-story"
              onClick={controller.toggleStory}
            >
              {controller.storyVisible
                ? levelThreeCopy.hideStory
                : levelThreeCopy.showStory}
            </Button>
          </div>
          {controller.storyVisible && (
            <p
              id="game-recap-story"
              className="mt-3 text-sm leading-relaxed font-semibold sm:text-base"
            >
              {levelThreeCopy.finaleIntro}
            </p>
          )}
        </div>
        <div
          role="tablist"
          aria-label={levelThreeCopy.tabListLabel}
          className="grid grid-cols-3 gap-1 border-b-2 pb-3 sm:gap-2"
        >
          {LEVEL_THREE_TABS.map((tab, index) => (
            <button
              key={tab}
              ref={(element) => controller.registerTab(index, element)}
              type="button"
              role="tab"
              id={`game-over-tab-${index}`}
              aria-controls={`game-over-panel-${index}`}
              aria-selected={controller.activeTab === tab}
              tabIndex={controller.activeTab === tab ? 0 : -1}
              onClick={() => controller.setActiveTab(tab)}
              onKeyDown={(event) => controller.handleTabKeyDown(event, index)}
              className="min-h-10 rounded-lg border-2 px-1 py-2 text-xs leading-tight font-black outline-none focus-visible:ring-3 focus-visible:ring-ring aria-selected:border-foreground aria-selected:bg-foreground aria-selected:text-background sm:min-h-12 sm:px-4 sm:py-3 sm:text-base"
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
      {controller.playAgainOpen && (
        <PlayAgainDialog
          gameId={gameId}
          onCreated={controller.stageRematch}
          onClose={controller.closePlayAgain}
        />
      )}
      {controller.pendingRematch && (
        <GameConfirmationDialog
          title={levelThreeCopy.rematchConfirmTitle}
          confirmLabel={levelThreeCopy.joinNewGame}
          cancelLabel={levelThreeCopy.cancel}
          onConfirm={controller.confirmRematch}
          onClose={controller.declineRematch}
        >
          <p className="font-semibold">{levelThreeCopy.rematchConfirmBody}</p>
        </GameConfirmationDialog>
      )}
      <GameMessagingPanel
        gameId={gameId}
        hasPlayerIdentity={hasPlayerIdentity}
      />
    </GameScreenShell>
  )
}
