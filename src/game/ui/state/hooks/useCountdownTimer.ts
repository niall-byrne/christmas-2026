"use client"

import { useCallback, useEffect, useState } from "react"

export function useCountdownTimer(
  active: boolean,
  duration = 15,
  endsAt?: string | null,
  serverOffsetMs = 0
) {
  const readRemaining = useCallback(() => {
    if (endsAt) {
      return Math.max(
        0,
        Math.ceil((Date.parse(endsAt) - (Date.now() + serverOffsetMs)) / 1000)
      )
    }
    return duration
  }, [duration, endsAt, serverOffsetMs])

  const [remaining, setRemaining] = useState<number | null>(() =>
    active ? readRemaining() : null
  )

  useEffect(() => {
    if (!active) return

    const resetTimer = window.setTimeout(() => {
      setRemaining(readRemaining())
    }, 0)
    const interval = window.setInterval(() => {
      setRemaining((current) => {
        if (endsAt) return readRemaining()
        if (current === null) return duration
        return Math.max(0, current - 1)
      })
    }, 250)

    return () => {
      window.clearTimeout(resetTimer)
      window.clearInterval(interval)
    }
  }, [active, duration, endsAt, serverOffsetMs, readRemaining])

  return active ? remaining : null
}
