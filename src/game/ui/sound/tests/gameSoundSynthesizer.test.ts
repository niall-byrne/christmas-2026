import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  playGameSynth,
  resetGameSynthAudioContext,
} from "@/game/ui/sound/gameSoundSynthesizer"

class FakeParam {
  setValueAtTime = vi.fn()
  linearRampToValueAtTime = vi.fn()
  exponentialRampToValueAtTime = vi.fn()
}

class FakeOscillator {
  type: OscillatorType = "sine"
  frequency = new FakeParam()
  connect = vi.fn()
  start = vi.fn()
  stop = vi.fn()
}

class FakeGain {
  gain = new FakeParam()
  connect = vi.fn()
}

class FakeAudioContext {
  state: AudioContextState = "running"
  currentTime = 2
  destination = {}
  resume = vi.fn(async () => {})
  oscillators: FakeOscillator[] = []

  createOscillator(): OscillatorNode {
    const oscillator = new FakeOscillator()
    this.oscillators.push(oscillator)
    return oscillator as unknown as OscillatorNode
  }

  createGain(): GainNode {
    return new FakeGain() as unknown as GainNode
  }
}

describe("game sound synthesizer", () => {
  let context: FakeAudioContext

  beforeEach(() => {
    resetGameSynthAudioContext()
    context = new FakeAudioContext()
    vi.stubGlobal(
      "AudioContext",
      class {
        constructor() {
          return context
        }
      }
    )
  })

  afterEach(() => {
    resetGameSynthAudioContext()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it("schedules a short countdown tick", () => {
    playGameSynth("countdown-tick")

    expect(context.oscillators).toHaveLength(1)
    expect(context.oscillators[0].type).toBe("square")
    expect(context.oscillators[0].start).toHaveBeenCalledWith(2)
    expect(context.oscillators[0].stop).toHaveBeenCalledWith(2.055)
  })

  it("schedules two tones for a received message", () => {
    playGameSynth("message-received")

    expect(context.oscillators).toHaveLength(2)
    expect(
      context.oscillators[0].frequency.setValueAtTime
    ).toHaveBeenCalledWith(660, 2)
    expect(
      context.oscillators[1].frequency.setValueAtTime
    ).toHaveBeenCalledWith(880, 2.09)
  })

  it("schedules a descending tone for a dropped ornament", () => {
    playGameSynth("ornament-dropped")

    expect(context.oscillators).toHaveLength(1)
    expect(
      context.oscillators[0].frequency.setValueAtTime
    ).toHaveBeenCalledWith(220, 2)
    expect(
      context.oscillators[0].frequency.exponentialRampToValueAtTime
    ).toHaveBeenCalledWith(110, 2.16)
  })

  it("schedules three tones for a successfully landed ornament", () => {
    playGameSynth("ornament-landed")

    expect(context.oscillators).toHaveLength(3)
    expect(
      context.oscillators[2].frequency.setValueAtTime
    ).toHaveBeenCalledWith(784, 2.14)
  })

  it("schedules a short button click", () => {
    playGameSynth("button-click")

    expect(context.oscillators).toHaveLength(1)
    expect(context.oscillators[0].stop).toHaveBeenCalledWith(2.045)
  })

  it("creates a two-part typewriter sound for typing", () => {
    playGameSynth("typing")

    expect(context.oscillators).toHaveLength(2)
    expect(context.oscillators[0].type).toBe("square")
    expect(context.oscillators[1].type).toBe("triangle")
    expect(context.oscillators[1].start).toHaveBeenCalledWith(2.012)
  })

  it("raises countdown tick frequency for urgent countdowns", () => {
    playGameSynth("countdown-tick", 1.25)

    expect(
      context.oscillators[0].frequency.setValueAtTime
    ).toHaveBeenCalledWith(1100, 2)
  })
})
