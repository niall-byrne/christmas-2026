"use client"

import { gameSoundEventChannel } from "@/game/ui/sound/gameSoundEventChannel"

class GameSoundEventGenerator {
  gameOver(gameId: string): void {
    gameSoundEventChannel.publish({ type: "game-over", gameId })
  }

  gameOverTie(gameId: string): void {
    gameSoundEventChannel.publish({ type: "game-over-tie", gameId })
  }

  cardRevealed(gameId: string): void {
    gameSoundEventChannel.publish({ type: "card-revealed", gameId })
  }

  finalScoresRevealed(gameId: string): void {
    gameSoundEventChannel.publish({ type: "final-scores-revealed", gameId })
  }

  bonusCardDelivered(gameId: string): void {
    gameSoundEventChannel.publish({ type: "bonus-card-delivered", gameId })
  }

  readySelected(gameId = ""): void {
    gameSoundEventChannel.publish({ type: "ready-selected", gameId })
  }

  typing(gameId = ""): void {
    gameSoundEventChannel.publish({ type: "typing", gameId })
  }

  readyDeselected(gameId = ""): void {
    gameSoundEventChannel.publish({ type: "ready-deselected", gameId })
  }

  buttonClick(gameId = ""): void {
    gameSoundEventChannel.publish({ type: "button-click", gameId })
  }

  bonus(gameId: string): void {
    gameSoundEventChannel.publish({ type: "bonus", gameId })
  }

  countdownTick(gameId: string, secondsRemaining: number): void {
    gameSoundEventChannel.publish({
      type: "countdown-tick",
      gameId,
      secondsRemaining,
    })
  }

  error(gameId: string): void {
    gameSoundEventChannel.publish({ type: "error", gameId })
  }

  failure(gameId: string): void {
    gameSoundEventChannel.publish({ type: "failure", gameId })
  }

  levelTwoDogChasing(gameId: string): void {
    gameSoundEventChannel.publish({ type: "level-two-dog-chasing", gameId })
  }

  levelTwoDogHidden(gameId: string): void {
    gameSoundEventChannel.publish({ type: "level-two-dog-hidden", gameId })
  }

  levelTwoDogRetreating(gameId: string): void {
    gameSoundEventChannel.publish({ type: "level-two-dog-retreating", gameId })
  }

  levelTwoDogTackled(gameId: string): void {
    gameSoundEventChannel.publish({ type: "level-two-dog-tackled", gameId })
  }

  levelTwoOrnamentDropped(gameId: string): void {
    gameSoundEventChannel.publish({
      type: "level-two-ornament-dropped",
      gameId,
    })
  }

  levelTwoOrnamentLanded(gameId: string): void {
    gameSoundEventChannel.publish({
      type: "level-two-ornament-landed",
      gameId,
    })
  }

  levelTwoOrnamentMissed(gameId: string): void {
    gameSoundEventChannel.publish({
      type: "level-two-ornament-missed",
      gameId,
    })
  }

  levelTwoRoleDeselected(gameId: string): void {
    gameSoundEventChannel.publish({ type: "level-two-role-deselected", gameId })
  }

  levelTwoRoleSelected(gameId: string): void {
    gameSoundEventChannel.publish({ type: "level-two-role-selected", gameId })
  }

  levelTwoTackleLockEnded(gameId: string): void {
    gameSoundEventChannel.publish({
      type: "level-two-tackle-lock-ended",
      gameId,
    })
  }

  levelTwoTreePlanting(gameId: string): void {
    gameSoundEventChannel.publish({ type: "level-two-tree-planting", gameId })
  }

  levelTwoTreePlanted(gameId: string): void {
    gameSoundEventChannel.publish({ type: "level-two-tree-planted", gameId })
  }

  levelTwoTreeMoved(gameId: string): void {
    gameSoundEventChannel.publish({ type: "level-two-tree-moved", gameId })
  }

  messageReceived(gameId: string): void {
    gameSoundEventChannel.publish({ type: "message-received", gameId })
  }

  passed(gameId: string): void {
    gameSoundEventChannel.publish({ type: "passed", gameId })
  }

  roundEnded(gameId: string): void {
    gameSoundEventChannel.publish({ type: "round-ended", gameId })
  }

  roundStarted(gameId: string): void {
    gameSoundEventChannel.publish({ type: "round-started", gameId })
  }

  success(gameId: string): void {
    gameSoundEventChannel.publish({ type: "success", gameId })
  }
}

export const gameSoundEvents = new GameSoundEventGenerator()
