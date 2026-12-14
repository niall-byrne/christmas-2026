"use client"

import type { ReactNode } from "react"
import { Button } from "@/ui/components/primitives/button"
import { GameModal } from "@/game/ui/components/common/GameModal"

export function GameConfirmationDialog({
  title,
  children,
  confirmLabel,
  cancelLabel,
  confirmVariant = "default",
  inFlight = false,
  error,
  onClose,
  onConfirm,
}: {
  title: string
  children: ReactNode
  confirmLabel: string
  cancelLabel: string
  confirmVariant?: "default" | "destructive"
  inFlight?: boolean
  error?: ReactNode
  onClose: () => void
  onConfirm: () => void
}) {
  return (
    <GameModal title={title} onClose={onClose}>
      {children}
      <div className="mt-5 flex gap-3">
        <Button
          variant={confirmVariant}
          className="min-h-12 flex-1"
          disabled={inFlight}
          onClick={onConfirm}
        >
          {confirmLabel}
        </Button>
        <Button
          variant="outline"
          className="min-h-12 border-red-800 bg-red-100 text-red-950 hover:bg-red-200 dark:border-red-200 dark:bg-red-950 dark:text-red-100 dark:hover:bg-red-900"
          onClick={onClose}
        >
          {cancelLabel}
        </Button>
      </div>
      {error && (
        <div role="alert" aria-atomic="true" className="mt-3">
          {error}
        </div>
      )}
    </GameModal>
  )
}
