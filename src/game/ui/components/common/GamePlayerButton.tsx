"use client"

import type { ReactNode } from "react"

export function GamePlayerButton({
  name,
  identityLabel,
  status,
  actionLabel,
  size = "compact",
  onClick,
}: {
  name: string
  identityLabel?: string
  status: ReactNode
  actionLabel: string
  size?: "compact" | "comfortable"
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full rounded-lg border-2 px-3 text-left hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring ${
        size === "comfortable" ? "min-h-12 py-3" : "min-h-12 py-2"
      }`}
    >
      <span className="flex items-center justify-between gap-3">
        <span className="font-bold">
          {name}
          {identityLabel && (
            <>
              {" "}
              <span className="text-sm">({identityLabel})</span>
            </>
          )}
        </span>
        <span className="shrink-0 text-sm font-semibold underline">
          {actionLabel}
        </span>
      </span>
      <span className="mt-1 block text-sm">{status}</span>
    </button>
  )
}
