import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import type { FormEvent } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { LobbyPasswordScreen } from "@/game/ui/components/lobby/screens/LobbyPasswordScreen"

vi.mock("@/game/ui/components/common/GameScreenShell", () => ({
  GameScreenShell: ({
    title,
    children,
  }: {
    title: string
    children: React.ReactNode
  }) => (
    <main>
      <h1>{title}</h1>
      {children}
    </main>
  ),
}))

describe("LobbyPasswordScreen", () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  describe("when password submission is requested", () => {
    let onSubmit: (event: FormEvent) => void

    beforeEach(() => {
      onSubmit = vi.fn<(event: FormEvent) => void>()
      vi.spyOn(HTMLFormElement.prototype, "requestSubmit").mockImplementation(
        function (this: HTMLFormElement) {
          this.dispatchEvent(
            new SubmitEvent("submit", { bubbles: true, cancelable: true })
          )
        }
      )
      render(
        <LobbyPasswordScreen
          password="secret"
          passwordError={null}
          inFlight={false}
          onPasswordChange={vi.fn()}
          onSubmit={onSubmit}
        />
      )
      fireEvent.click(screen.getByRole("button", { name: "Enter room" }))
    })

    it("calls the submit action", () => {
      expect(onSubmit).toHaveBeenCalledOnce()
    })
  })

  describe("when password entry changes", () => {
    let onPasswordChange: (password: string) => void

    beforeEach(() => {
      onPasswordChange = vi.fn<(password: string) => void>()
      render(
        <LobbyPasswordScreen
          password=""
          passwordError={null}
          inFlight={false}
          onPasswordChange={onPasswordChange}
          onSubmit={vi.fn()}
        />
      )
      fireEvent.change(screen.getByLabelText("Room password"), {
        target: { value: "secret" },
      })
    })

    it("reports the entered password", () => {
      expect(onPasswordChange).toHaveBeenCalledWith("secret")
    })
  })

  describe("when password submission is in flight", () => {
    beforeEach(() => {
      render(
        <LobbyPasswordScreen
          password="secret"
          passwordError="Incorrect"
          inFlight={true}
          onPasswordChange={vi.fn()}
          onSubmit={vi.fn()}
        />
      )
    })

    it("disables the submit action", () => {
      expect(
        (screen.getByRole("button", { name: "Working…" }) as HTMLButtonElement)
          .disabled
      ).toBe(true)
    })

    it("shows the password error", () => {
      expect(screen.getByRole("alert").textContent).toBe("Incorrect")
    })
  })
})
