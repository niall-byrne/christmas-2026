import { cleanup, fireEvent, render } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { GameSoundEvent } from "@/game/ui/sound/gameSoundEventChannel"
import {
  GAME_SOUND_CONFIG,
  gameSoundConfig,
  type GameSoundConfig,
} from "@/game/ui/sound/gameSoundConfig"
import type { GameSynthPreset } from "@/game/ui/sound/gameSoundSynthesizer"

const soundListenerMocks = vi.hoisted(() => ({
  subscribe: vi.fn(),
}))

vi.mock("@/ui/hooks/useGameSound", () => ({
  useGameSound: () => ({ isSoundEnabled: true, setSoundEnabled: vi.fn() }),
}))

const synthMocks = vi.hoisted(() => ({
  play: vi.fn(),
}))

const buttonSoundMocks = vi.hoisted(() => ({
  buttonClick: vi.fn(),
}))

vi.mock("@/game/ui/sound/gameSoundListener", () => ({
  subscribeToGameSoundEvents: soundListenerMocks.subscribe,
}))

vi.mock("@/game/ui/sound/gameSoundSynthesizer", () => ({
  playGameSynth: synthMocks.play,
}))

vi.mock("@/game/ui/sound/gameSoundEventGenerator", () => ({
  gameSoundEvents: buttonSoundMocks,
}))

import { GameSoundPlayer } from "@/game/ui/sound/gameSoundPlayer"

const TEST_FIXTURES = {
  gameId: "a1b2c3d4e5f6g7h8i9j0k1l2",
}

const SAMPLE = (path: string): GameSoundConfig => ({ type: "sample", path })
const SILENT: GameSoundConfig = { type: "silent" }

const SYNTH = (preset: GameSynthPreset): GameSoundConfig => ({
  type: "synth",
  preset,
})

const SOUND_CONFIG_SCENARIOS: Array<{
  label: string
  event: GameSoundEvent
  config: GameSoundConfig
}> = [
  {
    label: "ready selected",
    event: { type: "ready-selected", gameId: TEST_FIXTURES.gameId },
    config: SYNTH("ready-selected"),
  },
  {
    label: "ready deselected",
    event: { type: "ready-deselected", gameId: TEST_FIXTURES.gameId },
    config: SYNTH("ready-deselected"),
  },
  {
    label: "typing",
    event: { type: "typing", gameId: TEST_FIXTURES.gameId },
    config: SYNTH("typing"),
  },
  {
    label: "button click",
    event: { type: "button-click", gameId: TEST_FIXTURES.gameId },
    config: SYNTH("button-click"),
  },
  {
    label: "bonus",
    event: { type: "bonus", gameId: TEST_FIXTURES.gameId },
    config: SYNTH("bonus"),
  },
  {
    label: "game over",
    event: { type: "game-over", gameId: TEST_FIXTURES.gameId },
    config: SILENT,
  },
  {
    label: "game over tie",
    event: { type: "game-over-tie", gameId: TEST_FIXTURES.gameId },
    config: SILENT,
  },
  {
    label: "card revealed",
    event: { type: "card-revealed", gameId: TEST_FIXTURES.gameId },
    config: SAMPLE("/sounds/tada_397355.mp3"),
  },
  {
    label: "final scores revealed",
    event: { type: "final-scores-revealed", gameId: TEST_FIXTURES.gameId },
    config: SAMPLE("/sounds/tada_397355.mp3"),
  },
  {
    label: "bonus card delivered",
    event: { type: "bonus-card-delivered", gameId: TEST_FIXTURES.gameId },
    config: SAMPLE("/sounds/tada_397355.mp3"),
  },
  {
    label: "countdown tick",
    event: {
      type: "countdown-tick",
      gameId: TEST_FIXTURES.gameId,
      secondsRemaining: 10,
    },
    config: SYNTH("countdown-tick"),
  },
  {
    label: "error",
    event: { type: "error", gameId: TEST_FIXTURES.gameId },
    config: SYNTH("error"),
  },
  {
    label: "failure",
    event: { type: "failure", gameId: TEST_FIXTURES.gameId },
    config: SYNTH("failure"),
  },
  {
    label: "message received",
    event: { type: "message-received", gameId: TEST_FIXTURES.gameId },
    config: SYNTH("message-received"),
  },
  {
    label: "passed",
    event: { type: "passed", gameId: TEST_FIXTURES.gameId },
    config: SYNTH("passed"),
  },
  {
    label: "round ended",
    event: { type: "round-ended", gameId: TEST_FIXTURES.gameId },
    config: SAMPLE("/sounds/round_ends_258180.mp3"),
  },
  {
    label: "round started",
    event: { type: "round-started", gameId: TEST_FIXTURES.gameId },
    config: SAMPLE("/sounds/round_begins_476175.mp3"),
  },
  {
    label: "success",
    event: { type: "success", gameId: TEST_FIXTURES.gameId },
    config: SYNTH("success"),
  },
  {
    label: "role selected",
    event: { type: "level-two-role-selected", gameId: TEST_FIXTURES.gameId },
    config: SYNTH("role-selected"),
  },
  {
    label: "role deselected",
    event: { type: "level-two-role-deselected", gameId: TEST_FIXTURES.gameId },
    config: SYNTH("role-deselected"),
  },
  {
    label: "tree planting",
    event: { type: "level-two-tree-planting", gameId: TEST_FIXTURES.gameId },
    config: SYNTH("tree-planting"),
  },
  {
    label: "tree planted",
    event: { type: "level-two-tree-planted", gameId: TEST_FIXTURES.gameId },
    config: SYNTH("tree-planted"),
  },
  {
    label: "tree moved",
    event: { type: "level-two-tree-moved", gameId: TEST_FIXTURES.gameId },
    config: SYNTH("tree-moved"),
  },
  {
    label: "ornament dropped",
    event: { type: "level-two-ornament-dropped", gameId: TEST_FIXTURES.gameId },
    config: SYNTH("ornament-dropped"),
  },
  {
    label: "ornament landed",
    event: { type: "level-two-ornament-landed", gameId: TEST_FIXTURES.gameId },
    config: SYNTH("ornament-landed"),
  },
  {
    label: "ornament missed",
    event: { type: "level-two-ornament-missed", gameId: TEST_FIXTURES.gameId },
    config: SAMPLE("/sounds/breaking_ornament_566453.mp3"),
  },
  {
    label: "dog chasing",
    event: { type: "level-two-dog-chasing", gameId: TEST_FIXTURES.gameId },
    config: SAMPLE("/sounds/dog_barking_853723.mp3"),
  },
  {
    label: "dog tackled",
    event: { type: "level-two-dog-tackled", gameId: TEST_FIXTURES.gameId },
    config: SAMPLE("/sounds/dog_barking_853723.mp3"),
  },
  {
    label: "dog retreating",
    event: { type: "level-two-dog-retreating", gameId: TEST_FIXTURES.gameId },
    config: SAMPLE("/sounds/dog_whining__188436.mp3"),
  },
  {
    label: "dog hidden",
    event: { type: "level-two-dog-hidden", gameId: TEST_FIXTURES.gameId },
    config: SILENT,
  },
  {
    label: "tackle lock ended",
    event: {
      type: "level-two-tackle-lock-ended",
      gameId: TEST_FIXTURES.gameId,
    },
    config: SAMPLE("/sounds/dog_whining__188436.mp3"),
  },
]

describe("game sound config", () => {
  it.each(SOUND_CONFIG_SCENARIOS)(
    "resolves the $label configuration",
    ({ event, config }) => {
      expect(gameSoundConfig(event)).toEqual(config)
    }
  )

  it("covers every game sound event type", () => {
    expect(Object.keys(GAME_SOUND_CONFIG).sort()).toEqual(
      SOUND_CONFIG_SCENARIOS.map(({ event }) => event.type).sort()
    )
  })
})

describe("game sound player", () => {
  let listener: ((event: GameSoundEvent) => void) | undefined
  let unsubscribe: ReturnType<typeof vi.fn>
  let audioPaths: string[]
  let audioPlay: ReturnType<typeof vi.fn>

  beforeEach(() => {
    unsubscribe = vi.fn()
    audioPlay = vi.fn().mockResolvedValue(undefined)
    audioPaths = []
    vi.stubGlobal(
      "Audio",
      class {
        play = audioPlay

        constructor(path: string) {
          audioPaths.push(path)
        }
      }
    )
    soundListenerMocks.subscribe.mockImplementation((nextListener) => {
      listener = nextListener
      return unsubscribe
    })
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
    vi.clearAllMocks()
  })

  it("plays the configured sample and does not call the synthesizer", () => {
    render(<GameSoundPlayer />)

    listener?.({ type: "round-started", gameId: TEST_FIXTURES.gameId })

    expect(audioPaths).toEqual(["/sounds/round_begins_476175.mp3"])
    expect(audioPlay).toHaveBeenCalledOnce()
    expect(synthMocks.play).not.toHaveBeenCalled()
  })

  it("plays nothing for a silent event", () => {
    render(<GameSoundPlayer />)

    listener?.({ type: "level-two-dog-hidden", gameId: TEST_FIXTURES.gameId })

    expect(synthMocks.play).not.toHaveBeenCalled()
    expect(audioPaths).toEqual([])
  })

  it("calls the synthesizer for a configured synth event", () => {
    render(<GameSoundPlayer />)

    listener?.({ type: "error", gameId: TEST_FIXTURES.gameId })

    expect(synthMocks.play).toHaveBeenCalledWith("error", 1)
    expect(audioPaths).toEqual([])
  })

  it("raises the countdown tick frequency in the final five seconds", () => {
    render(<GameSoundPlayer />)

    listener?.({
      type: "countdown-tick",
      gameId: TEST_FIXTURES.gameId,
      secondsRemaining: 5,
    })

    expect(synthMocks.play).toHaveBeenCalledWith("countdown-tick", 1.25)
  })

  it("publishes a button click sound for button interactions", () => {
    render(<GameSoundPlayer />)

    const button = document.createElement("button")
    document.body.appendChild(button)
    fireEvent.click(button)

    expect(buttonSoundMocks.buttonClick).toHaveBeenCalledOnce()
    button.remove()
  })

  it("unsubscribes when the player unmounts", () => {
    const rendered = render(<GameSoundPlayer />)

    rendered.unmount()

    expect(unsubscribe).toHaveBeenCalledOnce()
  })
})
