export type GameSoundEvent =
  | { type: "bonus"; gameId: string }
  | { type: "countdown-tick"; gameId: string; secondsRemaining: number }
  | { type: "error"; gameId: string }
  | { type: "failure"; gameId: string }
  | { type: "message-received"; gameId: string }
  | { type: "passed"; gameId: string }
  | { type: "round-ended"; gameId: string }
  | { type: "round-started"; gameId: string }
  | { type: "success"; gameId: string }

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
