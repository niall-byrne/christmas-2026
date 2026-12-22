import type { GameSoundEvent } from "@/game/ui/sound/gameSoundEventChannel"
import type { GameSynthPreset } from "@/game/ui/sound/gameSoundSynthesizer"

export type GameSoundConfig =
  | { type: "sample"; path: string }
  | { type: "synth"; preset: GameSynthPreset }
  | { type: "silent" }

export const GAME_SOUND_CONFIG = {
  "game-over": { type: "silent" },
  "game-over-tie": { type: "silent" },
  "card-revealed": { type: "sample", path: "/sounds/tada_397355.mp3" },
  "final-scores-revealed": {
    type: "sample",
    path: "/sounds/tada_397355.mp3",
  },
  "bonus-card-delivered": { type: "sample", path: "/sounds/tada_397355.mp3" },
  "button-click": { type: "synth", preset: "button-click" },
  "ready-selected": { type: "synth", preset: "ready-selected" },
  "ready-deselected": { type: "synth", preset: "ready-deselected" },
  typing: { type: "synth", preset: "typing" },
  bonus: { type: "synth", preset: "bonus" },
  "countdown-tick": { type: "synth", preset: "countdown-tick" },
  error: { type: "synth", preset: "error" },
  failure: { type: "synth", preset: "failure" },
  "message-received": { type: "synth", preset: "message-received" },
  passed: { type: "synth", preset: "passed" },
  "round-ended": { type: "sample", path: "/sounds/round_ends_258180.mp3" },
  "round-started": { type: "sample", path: "/sounds/round_begins_476175.mp3" },
  success: { type: "synth", preset: "success" },
  "level-two-role-selected": {
    type: "synth",
    preset: "role-selected",
  },
  "level-two-role-deselected": {
    type: "synth",
    preset: "role-deselected",
  },
  "level-two-tree-planting": {
    type: "synth",
    preset: "tree-planting",
  },
  "level-two-tree-planted": {
    type: "synth",
    preset: "tree-planted",
  },
  "level-two-tree-moved": {
    type: "synth",
    preset: "tree-moved",
  },
  "level-two-ornament-dropped": {
    type: "synth",
    preset: "ornament-dropped",
  },
  "level-two-ornament-landed": {
    type: "synth",
    preset: "ornament-landed",
  },
  "level-two-ornament-missed": {
    type: "sample",
    path: "/sounds/breaking_ornament_566453.mp3",
  },
  "level-two-dog-chasing": {
    type: "sample",
    path: "/sounds/dog_barking_853723.mp3",
  },
  "level-two-dog-tackled": {
    type: "sample",
    path: "/sounds/dog_barking_853723.mp3",
  },
  "level-two-dog-retreating": {
    type: "sample",
    path: "/sounds/dog_whining__188436.mp3",
  },
  "level-two-dog-hidden": { type: "silent" },
  "level-two-tackle-lock-ended": {
    type: "sample",
    path: "/sounds/dog_whining__188436.mp3",
  },
} satisfies Record<GameSoundEvent["type"], GameSoundConfig>

export function gameSoundConfig(event: GameSoundEvent): GameSoundConfig {
  return GAME_SOUND_CONFIG[event.type]
}
