"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import type { PlayerRemovalVoteStatusResponse } from "@/contracts/game/api/data/player"
import { gameSoundEvents } from "@/game/ui/sound/gameSoundEventGenerator"
import { lobbyCopy } from "@/game/ui/strings/lobby"

export function useLobbyStateRemovalVote(options: {
  gameId: string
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
  const [statusError, setStatusError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [loadedForKey, setLoadedForKey] = useState<string | null>(null)
  const requestId = useRef(0)
  const { targetPlayerId, callerPlayerId, fetchStatus } = options
  const statusKey = `${callerPlayerId ?? ""}:${targetPlayerId ?? ""}`
  const hasActiveTarget =
    Boolean(targetPlayerId && callerPlayerId) &&
    targetPlayerId !== callerPlayerId

  const refresh = useCallback(async () => {
    const currentRequestId = ++requestId.current
    if (
      !targetPlayerId ||
      !callerPlayerId ||
      targetPlayerId === callerPlayerId
    ) {
      setStatus(null)
      setStatusError(null)
      setLoading(false)
      setLoadedForKey(statusKey)
      return null
    }

    setLoading(true)
    setStatusError(null)
    try {
      const next = await fetchStatus(targetPlayerId)
      if (!next) throw new Error(lobbyCopy.removalStatusUnavailable)
      const value = { pending: next.pending, approved: next.approved }
      if (requestId.current === currentRequestId) {
        setStatus(value)
        setLoadedForKey(statusKey)
      }
      return value
    } catch (error) {
      if (requestId.current === currentRequestId) {
        gameSoundEvents.error(options.gameId)
        setStatus(null)
        setLoadedForKey(statusKey)
        setStatusError(
          error instanceof Error
            ? error.message
            : lobbyCopy.removalStatusUnavailable
        )
      }
      return null
    } finally {
      if (requestId.current === currentRequestId) setLoading(false)
    }
  }, [callerPlayerId, fetchStatus, options.gameId, statusKey, targetPlayerId])

  useEffect(() => {
    let active = true
    queueMicrotask(() => {
      if (active) void refresh()
    })
    return () => {
      active = false
      requestId.current += 1
    }
  }, [options.revision, refresh])

  const loadedForCurrentTarget = loadedForKey === statusKey

  return {
    status: loadedForCurrentTarget ? status : null,
    statusError: loadedForCurrentTarget ? statusError : null,
    loading: hasActiveTarget && (loading || !loadedForCurrentTarget),
    refresh,
  }
}
