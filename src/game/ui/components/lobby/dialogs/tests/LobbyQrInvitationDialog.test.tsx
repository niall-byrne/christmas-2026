import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { LobbyQrInvitation } from "@/game/ui/components/lobby/dialogs/LobbyQrInvitationDialog"

const toDataUrlMock = vi.hoisted(() => vi.fn())

vi.mock("qrcode", () => ({
  default: { toDataURL: toDataUrlMock },
}))

vi.mock("@/game/ui/components/common/GameModal", () => ({
  GameModal: ({
    title,
    children,
  }: {
    title: string
    children: React.ReactNode
  }) => (
    <div role="dialog" aria-label={title}>
      {children}
    </div>
  ),
}))

describe("LobbyQrInvitation", () => {
  const TEST_FIXTURES = {
    gameId: "game-123",
    password: "Rudolph & Sleigh",
  } as const

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  describe("when the QR payload is generated", () => {
    beforeEach(() => {
      toDataUrlMock.mockResolvedValue("data:image/png;base64,qr")
      vi.stubGlobal("navigator", {
        ...navigator,
        clipboard: { writeText: vi.fn().mockResolvedValue(undefined) },
      })
      render(
        <LobbyQrInvitation
          gameId={TEST_FIXTURES.gameId}
          password={TEST_FIXTURES.password}
        />
      )
      fireEvent.click(screen.getByRole("button", { name: "QR Code" }))
    })

    it("renders the QR payload and URL-encoded invitation link", async () => {
      await waitFor(() => {
        expect(
          screen.getByRole("img", { name: "Lobby invitation QR code" })
        ).toBeTruthy()
      })

      const link = screen.getByLabelText("Invitation link") as HTMLInputElement
      expect(link.value).toContain("/play/game/game-123?password=")
      expect(link.value).toContain("Rudolph+%26+Sleigh")
      expect(toDataUrlMock).toHaveBeenCalledWith(
        link.value,
        expect.objectContaining({ width: 320 })
      )
    })

    describe("when the modal is closed", () => {
      beforeEach(() => {
        fireEvent.click(screen.getByRole("button", { name: "Close" }))
      })

      it("removes the invitation dialog", () => {
        expect(screen.queryByRole("dialog")).toBeNull()
      })
    })

    describe("when the invitation link is copied", () => {
      beforeEach(async () => {
        await screen.findByRole("img", { name: "Lobby invitation QR code" })
        fireEvent.click(screen.getByRole("button", { name: "Copy link" }))
      })

      it("reports successful link copying", async () => {
        await waitFor(() => {
          expect(screen.getByText("Invitation link copied.")).toBeTruthy()
        })
      })
    })
  })

  describe("when the QR library rejects generation", () => {
    beforeEach(() => {
      toDataUrlMock.mockRejectedValue(new Error("QR generation failed"))
      render(
        <LobbyQrInvitation
          gameId={TEST_FIXTURES.gameId}
          password={TEST_FIXTURES.password}
        />
      )
      fireEvent.click(screen.getByRole("button", { name: "QR Code" }))
    })

    it("retains the fallback invitation link", async () => {
      await screen.findByRole("alert")
      expect(
        screen.getByText(
          "Could not generate the QR code. Use the invitation link below."
        )
      ).toBeTruthy()
      expect(screen.getByLabelText("Invitation link")).toBeTruthy()
    })
  })

  describe("when clipboard access is denied", () => {
    beforeEach(() => {
      toDataUrlMock.mockResolvedValue("data:image/png;base64,qr")
      vi.stubGlobal("navigator", {
        ...navigator,
        clipboard: {
          writeText: vi.fn().mockRejectedValue(new Error("Clipboard denied")),
        },
      })
      render(
        <LobbyQrInvitation
          gameId={TEST_FIXTURES.gameId}
          password={TEST_FIXTURES.password}
        />
      )
      fireEvent.click(screen.getByRole("button", { name: "QR Code" }))
      fireEvent.click(screen.getByRole("button", { name: "Copy link" }))
    })

    it("reports that copying failed without claiming success", async () => {
      await waitFor(() => {
        expect(
          screen.getByText(
            "Could not copy the link. Select and copy it manually."
          )
        ).toBeTruthy()
      })
      expect(screen.queryByText("Invitation link copied.")).toBeNull()
    })
  })

  describe("when no password is available", () => {
    beforeEach(() => {
      render(<LobbyQrInvitation gameId={TEST_FIXTURES.gameId} password="   " />)
      fireEvent.click(screen.getByRole("button", { name: "QR Code" }))
    })

    it("does not generate or display an invitation link", () => {
      expect(screen.queryByLabelText("Invitation link")).toBeNull()
      expect(toDataUrlMock).not.toHaveBeenCalled()
    })
  })
})
