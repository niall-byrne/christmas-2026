import { describe, expect, it } from "vitest"
import {
  lobbyCopy,
  lobbyTeamColorName,
  lobbyTeamColors,
} from "@/game/ui/strings/lobby"

describe("lobby team color labels", () => {
  const TEST_FIXTURES = {
    customColor: "#123456",
  } as const

  it.each(
    lobbyTeamColors.map(({ name, value }) => ({
      label: name,
      color: value,
      expected: name,
    }))
  )("labels the $label preset by name", ({ color, expected }) => {
    expect(lobbyTeamColorName(color)).toBe(expected)
  })

  it("labels colors outside the presets as custom", () => {
    expect(lobbyTeamColorName(TEST_FIXTURES.customColor)).toBe("Custom")
  })

  it("formats countdown values for the lobby announcement", () => {
    expect(lobbyCopy.countdownSeconds(15)).toBe("15 seconds")
  })
})
