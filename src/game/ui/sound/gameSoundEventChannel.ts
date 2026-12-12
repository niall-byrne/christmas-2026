export type GameSoundEvent =
  | { type: "message-received"; gameId: string }
  | { type: "error"; gameId: string }
  | { type: "countdown-tick"; gameId: string; secondsRemaining: number }

export type GameSoundEventListener = (event: GameSoundEvent) => void

class GameSoundEventChannel {
  private readonly listeners = new Set<GameSoundEventListener>()

  publish(event: GameSoundEvent): void {
    for (const listener of this.listeners) {
      try {
        listener(event)
      } catch (error) {
        console.error("Game sound event listener failed", error)
      }
    }
  }

  subscribe(listener: GameSoundEventListener): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }
}

export const gameSoundEventChannel = new GameSoundEventChannel()
