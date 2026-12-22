"use client"

import { useEffect } from "react"
import { GameModal } from "@/game/ui/components/common/GameModal"
import { levelOneCopy } from "@/game/ui/strings/levelOne"

export function LevelOneFeedbackToast({
  message,
  onDismiss,
  title = levelOneCopy.correct,
  variant = "success",
}: {
  message: string | null
  onDismiss?: () => void
  title?: string
  variant?: "success" | "notice"
}) {
  useEffect(() => {
    if (message) window.scrollTo({ top: 0, behavior: "smooth" })
  }, [message])

  if (!message) return null

  return (
    <GameModal title={title} onClose={onDismiss}>
      <button
        type="button"
        className={`w-full rounded-lg border-2 px-5 py-4 text-center text-xl leading-snug font-black outline-none focus-visible:ring-3 ${
          variant === "success"
            ? "border-emerald-950 bg-emerald-100 text-emerald-950 focus-visible:ring-emerald-950"
            : "border-amber-950 bg-amber-100 text-amber-950 focus-visible:ring-amber-950"
        }`}
        onClick={onDismiss}
        disabled={!onDismiss}
      >
        <span role="status" aria-live="polite" aria-atomic="true">
          {message}
        </span>
      </button>
    </GameModal>
  )
}
