import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const soundMocks = vi.hoisted(() => ({
  isEnabled: false,
  setEnabled: vi.fn(),
  unlock: vi.fn().mockResolvedValue(undefined),
}))

vi.mock("@/ui/hooks/useGameSound", () => ({
  useGameSound: () => ({
    isSoundEnabled: soundMocks.isEnabled,
    setSoundEnabled: soundMocks.setEnabled,
  }),
}))

vi.mock("@/game/ui/sound/gameSoundSynthesizer", () => ({
  unlockGameSynthAudio: soundMocks.unlock,
}))

import { GameSoundToggle } from "@/game/ui/components/common/GameSoundToggle"

describe("GameSoundToggle", () => {
  beforeEach(() => {
    soundMocks.isEnabled = false
  })

  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  it("renders an enable control when sound is disabled", () => {
    render(<GameSoundToggle />)

    expect(
      screen
        .getByRole("button", { name: "Enable game sounds" })
        .getAttribute("aria-pressed")
    ).toBe("false")
  })

  it("unlocks audio and enables sound when clicked", async () => {
    render(<GameSoundToggle />)

    fireEvent.click(screen.getByRole("button", { name: "Enable game sounds" }))

    await waitFor(() => {
      expect(soundMocks.unlock).toHaveBeenCalledOnce()
      expect(soundMocks.setEnabled).toHaveBeenCalledWith(true)
    })
  })

  it("disables sound immediately when already enabled", () => {
    soundMocks.isEnabled = true
    render(<GameSoundToggle />)

    fireEvent.click(screen.getByRole("button", { name: "Mute game sounds" }))

    expect(soundMocks.setEnabled).toHaveBeenCalledWith(false)
    expect(soundMocks.unlock).not.toHaveBeenCalled()
  })
})
