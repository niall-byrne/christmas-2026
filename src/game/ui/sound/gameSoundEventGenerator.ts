"use client"

import { gameSoundEventChannel } from "@/game/ui/sound/gameSoundEventChannel"

class GameSoundEventGenerator {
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
