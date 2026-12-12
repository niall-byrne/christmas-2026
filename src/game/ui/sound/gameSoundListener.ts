import {
  gameSoundEventChannel,
  type GameSoundEventListener,
} from "@/game/ui/sound/gameSoundEventChannel"

export function subscribeToGameSoundEvents(
  listener: GameSoundEventListener
): () => void {
  return gameSoundEventChannel.subscribe(listener)
}
