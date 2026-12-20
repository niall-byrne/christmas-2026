"use client"

export type GameSynthPreset =
  | "countdown-tick"
  | "error"
  | "failure"
  | "message-received"
  | "role-selected"
  | "role-deselected"
  | "ornament-dropped"
  | "ornament-landed"
  | "button-click"
  | "ready-selected"
  | "ready-deselected"
  | "typing"
  | "success"
  | "bonus"
  | "passed"
  | "tree-planting"
  | "tree-planted"
  | "tree-moved"

interface SynthTone {
  frequency: number
  endFrequency?: number
  startSeconds: number
  durationSeconds: number
  gain: number
  oscillatorType: OscillatorType
}

const SYNTH_TONES: Record<GameSynthPreset, readonly SynthTone[]> = {
  "countdown-tick": [
    {
      frequency: 880,
      startSeconds: 0,
      durationSeconds: 0.055,
      gain: 0.12,
      oscillatorType: "square",
    },
  ],
  error: [
    {
      frequency: 180,
      endFrequency: 150,
      startSeconds: 0,
      durationSeconds: 0.14,
      gain: 0.12,
      oscillatorType: "sawtooth",
    },
  ],
  failure: [
    {
      frequency: 392,
      endFrequency: 220,
      startSeconds: 0,
      durationSeconds: 0.32,
      gain: 0.14,
      oscillatorType: "triangle",
    },
  ],
  "message-received": [
    {
      frequency: 660,
      startSeconds: 0,
      durationSeconds: 0.08,
      gain: 0.09,
      oscillatorType: "sine",
    },
    {
      frequency: 880,
      startSeconds: 0.09,
      durationSeconds: 0.11,
      gain: 0.09,
      oscillatorType: "sine",
    },
  ],
  "role-selected": [
    {
      frequency: 523,
      startSeconds: 0,
      durationSeconds: 0.09,
      gain: 0.11,
      oscillatorType: "triangle",
    },
    {
      frequency: 659,
      startSeconds: 0.08,
      durationSeconds: 0.12,
      gain: 0.11,
      oscillatorType: "triangle",
    },
  ],
  "role-deselected": [
    {
      frequency: 659,
      startSeconds: 0,
      durationSeconds: 0.09,
      gain: 0.11,
      oscillatorType: "triangle",
    },
    {
      frequency: 523,
      startSeconds: 0.08,
      durationSeconds: 0.12,
      gain: 0.11,
      oscillatorType: "triangle",
    },
  ],
  "ornament-dropped": [
    {
      frequency: 220,
      endFrequency: 110,
      startSeconds: 0,
      durationSeconds: 0.16,
      gain: 0.12,
      oscillatorType: "triangle",
    },
  ],
  "ornament-landed": [
    {
      frequency: 523,
      startSeconds: 0,
      durationSeconds: 0.08,
      gain: 0.1,
      oscillatorType: "sine",
    },
    {
      frequency: 659,
      startSeconds: 0.07,
      durationSeconds: 0.08,
      gain: 0.1,
      oscillatorType: "sine",
    },
    {
      frequency: 784,
      startSeconds: 0.14,
      durationSeconds: 0.12,
      gain: 0.1,
      oscillatorType: "sine",
    },
  ],
  "ready-selected": [
    {
      frequency: 523,
      startSeconds: 0,
      durationSeconds: 0.1,
      gain: 0.12,
      oscillatorType: "triangle",
    },
    {
      frequency: 659,
      startSeconds: 0.09,
      durationSeconds: 0.14,
      gain: 0.12,
      oscillatorType: "triangle",
    },
  ],
  typing: [
    {
      frequency: 1180,
      endFrequency: 720,
      startSeconds: 0,
      durationSeconds: 0.018,
      gain: 0.04,
      oscillatorType: "square",
    },
    {
      frequency: 190,
      endFrequency: 120,
      startSeconds: 0.012,
      durationSeconds: 0.035,
      gain: 0.045,
      oscillatorType: "triangle",
    },
  ],
  "ready-deselected": [
    {
      frequency: 440,
      endFrequency: 330,
      startSeconds: 0,
      durationSeconds: 0.18,
      gain: 0.13,
      oscillatorType: "sawtooth",
    },
  ],
  "button-click": [
    {
      frequency: 740,
      endFrequency: 620,
      startSeconds: 0,
      durationSeconds: 0.045,
      gain: 0.09,
      oscillatorType: "sine",
    },
  ],
  success: [
    {
      frequency: 523,
      startSeconds: 0,
      durationSeconds: 0.09,
      gain: 0.11,
      oscillatorType: "triangle",
    },
    {
      frequency: 659,
      startSeconds: 0.07,
      durationSeconds: 0.09,
      gain: 0.11,
      oscillatorType: "triangle",
    },
  ],
  bonus: [
    {
      frequency: 523,
      startSeconds: 0,
      durationSeconds: 0.08,
      gain: 0.12,
      oscillatorType: "triangle",
    },
    {
      frequency: 659,
      startSeconds: 0.07,
      durationSeconds: 0.09,
      gain: 0.12,
      oscillatorType: "triangle",
    },
    {
      frequency: 784,
      startSeconds: 0.15,
      durationSeconds: 0.12,
      gain: 0.12,
      oscillatorType: "triangle",
    },
  ],
  passed: [
    {
      frequency: 330,
      endFrequency: 440,
      startSeconds: 0,
      durationSeconds: 0.18,
      gain: 0.11,
      oscillatorType: "triangle",
    },
  ],
  "tree-planting": [
    {
      frequency: 150,
      endFrequency: 210,
      startSeconds: 0,
      durationSeconds: 0.22,
      gain: 0.14,
      oscillatorType: "triangle",
    },
  ],
  "tree-planted": [
    {
      frequency: 196,
      startSeconds: 0,
      durationSeconds: 0.1,
      gain: 0.12,
      oscillatorType: "triangle",
    },
    {
      frequency: 247,
      startSeconds: 0.09,
      durationSeconds: 0.12,
      gain: 0.12,
      oscillatorType: "triangle",
    },
  ],
  "tree-moved": [
    {
      frequency: 190,
      endFrequency: 150,
      startSeconds: 0,
      durationSeconds: 0.08,
      gain: 0.1,
      oscillatorType: "triangle",
    },
  ],
}

let audioContext: AudioContext | undefined

export function resetGameSynthAudioContext(): void {
  audioContext = undefined
}

export async function unlockGameSynthAudio(): Promise<void> {
  const context = getAudioContext()
  if (!context) return
  if (context.state === "suspended") await context.resume()
}

function getAudioContext(): AudioContext | undefined {
  if (typeof window === "undefined") return undefined
  const AudioContextConstructor =
    window.AudioContext ??
    (
      window as typeof window & {
        webkitAudioContext?: typeof AudioContext
      }
    ).webkitAudioContext
  if (!AudioContextConstructor) return undefined

  audioContext ??= new AudioContextConstructor()
  return audioContext
}

export function playGameSynth(
  preset: GameSynthPreset,
  frequencyMultiplier = 1
): void {
  const context = getAudioContext()
  if (!context) return

  if (context.state === "suspended") {
    void context.resume()
  }

  const now = context.currentTime
  const tones = SYNTH_TONES[preset]

  for (const tone of tones) {
    const oscillator = context.createOscillator()
    const gain = context.createGain()
    const start = now + tone.startSeconds
    const end = start + tone.durationSeconds

    oscillator.type = tone.oscillatorType
    oscillator.frequency.setValueAtTime(
      tone.frequency * frequencyMultiplier,
      start
    )
    if (tone.endFrequency) {
      oscillator.frequency.exponentialRampToValueAtTime(
        tone.endFrequency * frequencyMultiplier,
        end
      )
    }

    gain.gain.setValueAtTime(0, start)
    gain.gain.linearRampToValueAtTime(
      Math.min(1, tone.gain * 1.5),
      start + 0.008
    )
    gain.gain.exponentialRampToValueAtTime(0.001, end)

    oscillator.connect(gain)
    gain.connect(context.destination)
    oscillator.start(start)
    oscillator.stop(end)
  }
}
