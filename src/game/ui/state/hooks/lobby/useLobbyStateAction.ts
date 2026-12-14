"use client"

import { useCallback, useRef, useState } from "react"

export function useLobbyStateAction() {
  const [inFlight, setInFlight] = useState(false)
  const inFlightRef = useRef(false)

  const run = useCallback(async (action: () => Promise<unknown>) => {
    if (inFlightRef.current) return null
    inFlightRef.current = true
    setInFlight(true)
    try {
      return await action()
    } finally {
      inFlightRef.current = false
      setInFlight(false)
    }
  }, [])

  return { inFlight, run }
}
