"use client"

import { gameSoundEventChannel } from "@/game/ui/sound/gameSoundEventChannel"

class GameSoundEventGenerator {
  messageReceived(gameId: string): void {
    gameSoundEventChannel.publish({ type: "message-received", gameId })
  }

  error(gameId: string): void {
    gameSoundEventChannel.publish({ type: "error", gameId })
  }

  countdownTick(gameId: string, secondsRemaining: number): void {
    gameSoundEventChannel.publish({
      type: "countdown-tick",
      gameId,
      secondsRemaining,
    })
  }
}

export const gameSoundEvents = new GameSoundEventGenerator()
