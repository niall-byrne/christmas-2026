import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { OrientationGuard } from "@/game/ui/components/common/OrientationGuard"

const originalMatchMedia = window.matchMedia

function mockMatchMedia(matches: boolean) {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn((query: string) => ({
      matches,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  })
}

describe("OrientationGuard", () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: originalMatchMedia,
    })
  })

  describe("when a mobile screen is landscape", () => {
    beforeEach(() => {
      mockMatchMedia(true)
      render(
        <OrientationGuard>
          <button>Keep playing</button>
        </OrientationGuard>
      )
    })

    it("asks the player to rotate the screen", () => {
      expect(
        screen.getByRole("heading", { name: "Please Rotate Your Screen" })
      ).toBeTruthy()
    })

    it("makes the underlying game inert", () => {
      expect(screen.getByText("Keep playing").closest("[inert]")).not.toBeNull()
    })
  })
})
