import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { ThemeProvider } from "@/ui/components/theme-provider"

const themeMock = vi.hoisted(() => ({
  resolvedTheme: "light",
  setTheme: vi.fn(),
}))

vi.mock("next-themes", () => ({
  ThemeProvider: ({ children, ...props }: { children: React.ReactNode }) => (
    <div data-testid="theme-provider" data-props={JSON.stringify(props)}>
      {children}
    </div>
  ),
  useTheme: () => themeMock,
}))

describe("ThemeProvider", () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  beforeEach(() => {
    themeMock.resolvedTheme = "light"
    themeMock.setTheme.mockReset()
  })

  describe("when provider children render", () => {
    beforeEach(() =>
      render(
        <ThemeProvider>
          <p>Content</p>
        </ThemeProvider>
      )
    )

    it("renders the configured provider around its children", () => {
      expect(screen.getByText("Content")).toBeTruthy()
      expect(
        screen.getByTestId("theme-provider").getAttribute("data-props")
      ).toContain("system")
    })
  })

  describe("with the D hotkey outside typing targets", () => {
    beforeEach(() => {
      render(
        <ThemeProvider>
          <p>Content</p>
        </ThemeProvider>
      )
      fireEvent.keyDown(window, { key: "d" })
    })

    it("switches to dark", () =>
      expect(themeMock.setTheme).toHaveBeenCalledWith("dark"))
  })

  describe("with dark theme resolved", () => {
    beforeEach(() => {
      themeMock.resolvedTheme = "dark"
      render(
        <ThemeProvider>
          <p>Content</p>
        </ThemeProvider>
      )
      fireEvent.keyDown(window, { key: "D" })
    })

    it("switches to light", () =>
      expect(themeMock.setTheme).toHaveBeenCalledWith("light"))
  })

  describe("with a modified hotkey", () => {
    beforeEach(() => {
      render(
        <ThemeProvider>
          <p>Content</p>
        </ThemeProvider>
      )
      fireEvent.keyDown(window, { key: "d", ctrlKey: true })
    })
    it("does not change theme", () =>
      expect(themeMock.setTheme).not.toHaveBeenCalled())
  })

  describe("with a repeated hotkey", () => {
    beforeEach(() => {
      render(
        <ThemeProvider>
          <p>Content</p>
        </ThemeProvider>
      )
      fireEvent.keyDown(window, { key: "d", repeat: true })
    })
    it("does not change theme", () =>
      expect(themeMock.setTheme).not.toHaveBeenCalled())
  })

  describe("with a prevented hotkey", () => {
    beforeEach(() => {
      render(
        <ThemeProvider>
          <p>Content</p>
        </ThemeProvider>
      )
      const prevented = new KeyboardEvent("keydown", {
        key: "d",
        cancelable: true,
      })
      prevented.preventDefault()
      window.dispatchEvent(prevented)
    })
    it("does not change theme", () =>
      expect(themeMock.setTheme).not.toHaveBeenCalled())
  })

  describe("while typing in a form control", () => {
    beforeEach(() => {
      render(
        <ThemeProvider>
          <input aria-label="Name" />
        </ThemeProvider>
      )
      fireEvent.keyDown(screen.getByRole("textbox"), { key: "d" })
    })

    it("does not change theme", () =>
      expect(themeMock.setTheme).not.toHaveBeenCalled())
  })

  describe("with a non-D key", () => {
    beforeEach(() => {
      render(
        <ThemeProvider>
          <p>Content</p>
        </ThemeProvider>
      )
      fireEvent.keyDown(window, { key: "x" })
    })

    it("does not change theme", () =>
      expect(themeMock.setTheme).not.toHaveBeenCalled())
  })
})
