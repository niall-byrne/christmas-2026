export type GameSoundEvent =
  | { type: "button-click"; gameId: string }
  | { type: "ready-selected"; gameId: string }
  | { type: "ready-deselected"; gameId: string }
  | { type: "typing"; gameId: string }
  | { type: "bonus"; gameId: string }
  | { type: "countdown-tick"; gameId: string; secondsRemaining: number }
  | { type: "error"; gameId: string }
  | { type: "failure"; gameId: string }
  | { type: "message-received"; gameId: string }
  | { type: "passed"; gameId: string }
  | { type: "round-ended"; gameId: string }
  | { type: "round-started"; gameId: string }
  | { type: "success"; gameId: string }
  | { type: "level-two-role-selected"; gameId: string }
  | { type: "level-two-role-deselected"; gameId: string }
  | { type: "level-two-tree-planting"; gameId: string }
  | { type: "level-two-tree-planted"; gameId: string }
  | { type: "level-two-tree-moved"; gameId: string }
  | { type: "level-two-ornament-dropped"; gameId: string }
  | { type: "level-two-ornament-landed"; gameId: string }
  | { type: "level-two-ornament-missed"; gameId: string }
  | { type: "level-two-dog-chasing"; gameId: string }
  | { type: "level-two-dog-tackled"; gameId: string }
  | { type: "level-two-dog-retreating"; gameId: string }
  | { type: "level-two-dog-hidden"; gameId: string }
  | { type: "level-two-tackle-lock-ended"; gameId: string }
  | { type: "game-over"; gameId: string }
  | { type: "game-over-tie"; gameId: string }
  | { type: "card-revealed"; gameId: string }
  | { type: "final-scores-revealed"; gameId: string }
  | { type: "bonus-card-delivered"; gameId: string }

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
