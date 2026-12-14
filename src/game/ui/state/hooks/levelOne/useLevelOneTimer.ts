"use client"

import { useEffect, useMemo, useState } from "react"
import type { GameReadResponse } from "@/contracts/game/api/data/game"
import {
  LEVEL_ONE_URGENT_SECONDS,
  levelOneCopy,
} from "@/game/ui/strings/levelOne"

export function useLevelOneTimer(
  snapshot: GameReadResponse,
  serverOffsetMs: number
) {
  const levelOne = snapshot.levels[1]
  const [nowMs, setNowMs] = useState(() => Date.now() + serverOffsetMs)

  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now() + serverOffsetMs)
    }, 250)
    return () => clearInterval(timer)
  }, [serverOffsetMs])

  const remainingSeconds = useMemo(() => {
    if (!levelOne?.roundEndsAt) return 0
    return Math.max(
      0,
      Math.ceil((Date.parse(levelOne.roundEndsAt) - nowMs) / 1000)
    )
  }, [levelOne?.roundEndsAt, nowMs])

  const countdownText =
    remainingSeconds === 0
      ? levelOneCopy.countdownComplete
      : remainingSeconds <= LEVEL_ONE_URGENT_SECONDS
        ? levelOneCopy.countdownUrgent(remainingSeconds)
        : levelOneCopy.countdown(remainingSeconds)

  const countdownVariant =
    remainingSeconds === 0
      ? "complete"
      : remainingSeconds <= LEVEL_ONE_URGENT_SECONDS
        ? "urgent"
        : "normal"

  return { remainingSeconds, countdownText, countdownVariant, nowMs }
}
