"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { gameSoundEvents } from "@/game/ui/sound/gameSoundEventGenerator"

export function useCountdownTimer(
  active: boolean,
  duration = 15,
  endsAt?: string | null,
  serverOffsetMs = 0,
  gameId?: string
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
  const lastTickRef = useRef<number | null>(active ? readRemaining() : null)

  useEffect(() => {
    if (!active) return

    const resetTimer = window.setTimeout(() => {
      const next = readRemaining()
      lastTickRef.current = next
      setRemaining(next)
      if (gameId && next > 0) gameSoundEvents.countdownTick(gameId, next)
    }, 0)
    const interval = window.setInterval(() => {
      setRemaining((current) => {
        const next = endsAt
          ? readRemaining()
          : current === null
            ? duration
            : Math.max(0, current - 1)
        if (gameId && next > 0 && next !== lastTickRef.current) {
          gameSoundEvents.countdownTick(gameId, next)
          lastTickRef.current = next
        }
        return next
      })
    }, 250)

    return () => {
      window.clearTimeout(resetTimer)
      window.clearInterval(interval)
    }
  }, [active, duration, endsAt, serverOffsetMs, readRemaining, gameId])

  return active ? remaining : null
}
