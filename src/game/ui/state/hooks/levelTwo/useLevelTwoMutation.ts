"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { gameClientState } from "@/game/ui/state/clientState"

export type LevelTwoMutate = <T>(
  path: string,
  options?: RequestInit
) => Promise<T | null>

async function readLevelTwoError(response: Response): Promise<string> {
  try {
    const body: unknown = await response.clone().json()
    if (
      typeof body === "object" &&
      body !== null &&
      "message" in body &&
      typeof body.message === "string"
    ) {
      return body.message
    }
  } catch {}
  return `Request failed (${response.status}).`
}

export function useLevelTwoMutation(gameId: string) {
  const [inFlight, setInFlight] = useState(false)
  const [mutationError, setMutationError] = useState<string | null>(null)
  const [serverOffsetMs, setServerOffsetMs] = useState(0)
  const [snapshotError, setSnapshotError] = useState(false)
  const [terminalError, setTerminalError] = useState<
    "unauthorized" | "not-found" | null
  >(null)
  const inFlightRef = useRef(false)

  const observeServerTime = useCallback((response: Response) => {
    const dateHeader = response.headers.get("Date")
    if (!dateHeader) return
    const serverTime = Date.parse(dateHeader)
    if (!Number.isFinite(serverTime)) return
    setServerOffsetMs(serverTime - Date.now())
  }, [])

  const refreshSnapshot = useCallback(async () => {
    try {
      const response = await fetch(
        `/api/v1/games/${encodeURIComponent(gameId)}`,
        { cache: "no-store" }
      )
      if (response.status === 401) {
        setTerminalError("unauthorized")
        setSnapshotError(false)
        return
      }
      if (response.status === 404) {
        setTerminalError("not-found")
        setSnapshotError(false)
        return
      }
      if (!response.ok) return
      gameClientState.applySnapshot(await response.json())
    } catch {}
  }, [gameId])

  const fetchSnapshot = useCallback(async () => {
    try {
      const response = await fetch(
        `/api/v1/games/${encodeURIComponent(gameId)}`,
        { cache: "no-store" }
      )
      observeServerTime(response)
      if (response.status === 401) {
        setTerminalError("unauthorized")
        setSnapshotError(false)
        return false
      }
      if (response.status === 404) {
        setTerminalError("not-found")
        setSnapshotError(false)
        return false
      }
      if (!response.ok) {
        setSnapshotError(true)
        return false
      }
      const result = gameClientState.applySnapshot(await response.json())
      if (result !== "invalid") {
        setTerminalError(null)
        setSnapshotError(false)
        return true
      }
      setSnapshotError(true)
      return false
    } catch {
      setSnapshotError(true)
      return false
    }
  }, [gameId, observeServerTime])

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchSnapshot()
    }, 0)
    return () => clearTimeout(timer)
  }, [fetchSnapshot])

  const mutate = useCallback<LevelTwoMutate>(
    async <T>(path: string, options?: RequestInit): Promise<T | null> => {
      if (inFlightRef.current) return null
      inFlightRef.current = true
      setMutationError(null)
      setInFlight(true)
      try {
        const response = await fetch(path, options)
        observeServerTime(response)
        if (response.status === 401) {
          setTerminalError("unauthorized")
          await refreshSnapshot()
          return null
        }
        if (response.status === 404) {
          setTerminalError("not-found")
          await refreshSnapshot()
          return null
        }
        if (!response.ok) {
          setMutationError(await readLevelTwoError(response))
          await refreshSnapshot()
          return null
        }
        const value = (await response.json()) as T
        await refreshSnapshot()
        return value
      } catch {
        setMutationError("Unable to complete the request.")
        return null
      } finally {
        inFlightRef.current = false
        setInFlight(false)
      }
    },
    [observeServerTime, refreshSnapshot]
  )

  const retryTerminal = useCallback(async () => {
    await fetchSnapshot()
  }, [fetchSnapshot])

  return {
    inFlight,
    mutationError,
    serverOffsetMs,
    snapshotError,
    terminalError,
    mutate,
    retryTerminal,
  }
}
