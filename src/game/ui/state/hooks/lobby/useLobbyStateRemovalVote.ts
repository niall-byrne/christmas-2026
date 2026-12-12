"use client"

import { useCallback, useEffect, useState } from "react"
import type { PlayerRemovalVoteStatusResponse } from "@/contracts/game/api/data/player"

export function useLobbyStateRemovalVote(options: {
  targetPlayerId: string | null
  callerPlayerId: string | null
  fetchStatus: (
    targetPlayerId: string
  ) => Promise<PlayerRemovalVoteStatusResponse | null>
  revision: number | null
}) {
  const [status, setStatus] = useState<{
    pending: boolean
    approved: boolean
  } | null>(null)
  const { targetPlayerId, callerPlayerId, fetchStatus } = options

  const refresh = useCallback(async () => {
    if (
      !targetPlayerId ||
      !callerPlayerId ||
      targetPlayerId === callerPlayerId
    ) {
      setStatus(null)
      return null
    }
    const next = await fetchStatus(targetPlayerId)
    const value = next
      ? { pending: next.pending, approved: next.approved }
      : null
    setStatus(value)
    return value
  }, [callerPlayerId, fetchStatus, targetPlayerId])

  useEffect(() => {
    if (!targetPlayerId || targetPlayerId === callerPlayerId) {
      queueMicrotask(() => setStatus(null))
      return
    }

    let cancelled = false
    void fetchStatus(targetPlayerId).then((next) => {
      if (cancelled) return
      setStatus(
        next ? { pending: next.pending, approved: next.approved } : null
      )
    })
    return () => {
      cancelled = true
    }
  }, [options.revision, targetPlayerId, callerPlayerId, fetchStatus])

  return { status, refresh }
}
