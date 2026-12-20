"use client"

import { Volume2, VolumeX } from "lucide-react"

import { unlockGameSynthAudio } from "@/game/ui/sound/gameSoundSynthesizer"
import { Button } from "@/ui/components/primitives/button"
import { useGameSound } from "@/ui/hooks/useGameSound"

export function GameSoundToggle() {
  const { isSoundEnabled, setSoundEnabled } = useGameSound()

  const toggleSound = () => {
    if (isSoundEnabled) {
      setSoundEnabled(false)
      return
    }

    void unlockGameSynthAudio().finally(() => setSoundEnabled(true))
  }

  const label = isSoundEnabled ? "Mute game sounds" : "Enable game sounds"

  return (
    <Button
      type="button"
      variant="outline"
      size="icon"
      onClick={toggleSound}
      aria-label={label}
      aria-pressed={isSoundEnabled}
      title={label}
      className="min-h-12 min-w-12"
    >
      {isSoundEnabled ? (
        <Volume2 aria-hidden="true" />
      ) : (
        <VolumeX aria-hidden="true" />
      )}
    </Button>
  )
}
