"use client"

import { useEffect, useState } from "react"
import { Copy, QrCode } from "lucide-react"
import { Button } from "@/ui/components/primitives/button"
import { Input } from "@/ui/components/primitives/input"
import { GameModal } from "@/game/ui/components/common/GameModal"
import { lobbyCopy } from "@/game/ui/strings/lobby"

function LobbyQrInvitationDialog({
  gameId,
  password,
  onClose,
}: {
  gameId: string
  password: string
  onClose: () => void
}) {
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null)
  const [qrError, setQrError] = useState(false)
  const [copyStatus, setCopyStatus] = useState<string | null>(null)

  const invitationUrl =
    typeof window === "undefined" || !gameId || !password.trim()
      ? ""
      : (() => {
          const url = new URL(
            `/play/game/${encodeURIComponent(gameId)}`,
            window.location.origin
          )
          url.searchParams.set("password", password.trim())
          return url.toString()
        })()

  useEffect(() => {
    let cancelled = false
    if (!invitationUrl) return

    void import("qrcode")
      .then(({ default: QRCode }) =>
        QRCode.toDataURL(invitationUrl, {
          width: 320,
          margin: 2,
          errorCorrectionLevel: "M",
        })
      )
      .then((dataUrl) => {
        if (!cancelled) setQrDataUrl(dataUrl)
      })
      .catch(() => {
        if (!cancelled) setQrError(true)
      })

    return () => {
      cancelled = true
    }
  }, [invitationUrl])

  async function copyInvitationUrl() {
    if (!invitationUrl) return
    try {
      await navigator.clipboard.writeText(invitationUrl)
      setCopyStatus(lobbyCopy.qrCopied)
    } catch {
      setCopyStatus(lobbyCopy.qrCopyError)
    }
  }

  return (
    <GameModal title={lobbyCopy.qrTitle} onClose={onClose}>
      <p className="font-semibold">{lobbyCopy.qrDescription}</p>
      <div className="mx-auto mt-4 flex min-h-80 max-w-80 items-center justify-center rounded-lg border-2 bg-white p-3">
        {qrDataUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={qrDataUrl}
            alt="Lobby invitation QR code"
            className="h-auto w-full"
          />
        ) : qrError ? (
          <p role="alert" className="text-center font-bold text-red-800">
            {lobbyCopy.qrLoadError}
          </p>
        ) : (
          <p role="status" className="text-center font-bold">
            {lobbyCopy.qrGenerating}
          </p>
        )}
      </div>

      {invitationUrl && (
        <div className="mt-4">
          <label className="block font-bold" htmlFor="lobby-invitation-link">
            {lobbyCopy.qrInvitationLabel}
          </label>
          <div className="mt-2 flex gap-2">
            <Input
              id="lobby-invitation-link"
              readOnly
              value={invitationUrl}
              className="h-12"
              onFocus={(event) => event.currentTarget.select()}
            />
            <Button
              type="button"
              variant="outline"
              className="min-h-12"
              onClick={() => void copyInvitationUrl()}
              aria-label={lobbyCopy.qrCopy}
            >
              <Copy />
            </Button>
          </div>
        </div>
      )}

      {copyStatus && (
        <p role="status" aria-live="polite" className="mt-3 font-bold">
          {copyStatus}
        </p>
      )}

      <div className="mt-5">
        <Button
          type="button"
          variant="outline"
          className="min-h-12 w-full"
          onClick={onClose}
        >
          {lobbyCopy.close}
        </Button>
      </div>
    </GameModal>
  )
}

export function LobbyQrInvitation({
  gameId,
  password,
}: {
  gameId: string
  password: string
}) {
  const [open, setOpen] = useState(false)

  return (
    <>
      <Button
        type="button"
        variant="outline"
        className="min-h-12 px-3"
        onClick={() => setOpen(true)}
        aria-label={lobbyCopy.qrCode}
        title={lobbyCopy.qrCode}
      >
        <QrCode />
        <span className="hidden sm:inline">{lobbyCopy.qrCode}</span>
      </Button>
      {open && (
        <LobbyQrInvitationDialog
          gameId={gameId}
          password={password}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  )
}
