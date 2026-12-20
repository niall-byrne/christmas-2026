"use client"

import { useEffect } from "react"

import { gameSoundConfig } from "@/game/ui/sound/gameSoundConfig"
import { subscribeToGameSoundEvents } from "@/game/ui/sound/gameSoundListener"
import { gameSoundEvents } from "@/game/ui/sound/gameSoundEventGenerator"
import { playGameSynth } from "@/game/ui/sound/gameSoundSynthesizer"
import { useGameSound } from "@/ui/hooks/useGameSound"

export function GameSoundPlayer() {
  const { isSoundEnabled } = useGameSound()

  useEffect(() => {
    if (!isSoundEnabled) return

    const handleDocumentClick = (event: MouseEvent) => {
      if (!(event.target instanceof Element)) return
      const button = event.target.closest(
        "button, [role='button'], input[type='button'], input[type='submit']"
      )
      if (button && !button.hasAttribute("data-game-sound-suppress")) {
        gameSoundEvents.buttonClick()
      }
    }

    document.addEventListener("click", handleDocumentClick)

    const unsubscribe = subscribeToGameSoundEvents((event) => {
      const config = gameSoundConfig(event)

      if (config.type === "silent") return

      if (config.type === "synth") {
        const urgentMultiplier =
          event.type === "countdown-tick" && event.secondsRemaining <= 5
            ? 1.25
            : 1
        playGameSynth(config.preset, urgentMultiplier)
        return
      }

      const audio = new Audio(config.path)
      void audio.play().catch((error: unknown) => {
        console.warn("Game sound playback was unavailable", error)
      })
    })

    return () => {
      document.removeEventListener("click", handleDocumentClick)
      unsubscribe()
    }
  }, [isSoundEnabled])

  return null
}
