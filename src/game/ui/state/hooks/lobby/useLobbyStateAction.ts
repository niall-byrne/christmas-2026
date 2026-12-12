"use client"

import { useCallback, useState } from "react"

export function useLobbyStateAction() {
  const [inFlight, setInFlight] = useState(false)

  const run = useCallback(
    async (action: () => Promise<unknown>) => {
      if (inFlight) return null
      setInFlight(true)
      try {
        return await action()
      } finally {
        setInFlight(false)
      }
    },
    [inFlight]
  )

  return { inFlight, run }
}
