"use client"

import { useState } from "react"

export function useLevelOneStatusModal(mutationError: string | null) {
  const [dismissedError, setDismissedError] = useState<string | null>(null)
  const visibleError =
    mutationError && mutationError !== dismissedError ? mutationError : null

  return {
    visibleError,
    dismissError: () => setDismissedError(mutationError),
  }
}
