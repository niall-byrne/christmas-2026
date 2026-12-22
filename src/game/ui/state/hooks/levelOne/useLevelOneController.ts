"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import type {
  LevelOneAnswerResponse,
  LevelOneDoneResponse,
  LevelOneNextResponse,
  LevelOnePassResponse,
  LevelOneReadyResponse,
} from "@/contracts/game/api/data/levelOne"
import { gameClientState } from "@/game/ui/state/clientState"
import { levelOneCopy } from "@/game/ui/strings/levelOne"

async function readLevelOneError(
  response: Response
): Promise<{ message: string; noActiveItem: boolean }> {
  try {
    const body: unknown = await response.clone().json()
    if (
      typeof body === "object" &&
      body !== null &&
      "code" in body &&
      body.code === "NO_ACTIVE_ITEM"
    ) {
      return {
        message: "",
        noActiveItem: true,
      }
    }
    if (
      typeof body === "object" &&
      body !== null &&
      "message" in body &&
      typeof body.message === "string"
    ) {
      return { message: body.message, noActiveItem: false }
    }
  } catch {}
  return {
    message: levelOneCopy.requestFailed(response.status),
    noActiveItem: false,
  }
}

export function useLevelOneController(gameId: string) {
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

  const refreshMutationSnapshot = useCallback(async () => {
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
      const snapshot: unknown = await response.json()
      gameClientState.applySnapshot(snapshot)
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
        setSnapshotError(false)
        setTerminalError("unauthorized")
        return false
      }
      if (response.status === 404) {
        setSnapshotError(false)
        setTerminalError("not-found")
        return false
      }
      if (!response.ok) {
        setSnapshotError(true)
        return false
      }
      const snapshot: unknown = await response.json()
      const result = gameClientState.applySnapshot(snapshot)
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

  const mutate = useCallback(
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
          await refreshMutationSnapshot()
          return null
        }
        if (response.status === 404) {
          setTerminalError("not-found")
          await refreshMutationSnapshot()
          return null
        }
        if (!response.ok) {
          const error = await readLevelOneError(response)
          setMutationError(error.message)
          await refreshMutationSnapshot()
          return null
        }
        const value = (await response.json()) as T
        await refreshMutationSnapshot()
        return value
      } catch {
        setMutationError(levelOneCopy.unexpectedError)
        return null
      } finally {
        inFlightRef.current = false
        setInFlight(false)
      }
    },
    [refreshMutationSnapshot, observeServerTime]
  )

  const setReadyForRound = useCallback(async () => {
    return mutate<LevelOneReadyResponse>(
      `/api/v1/games/${encodeURIComponent(gameId)}/levels/1/ready`,
      { method: "POST" }
    )
  }, [gameId, mutate])

  const waitForRound = useCallback(async () => {
    return mutate<LevelOneReadyResponse>(
      `/api/v1/games/${encodeURIComponent(gameId)}/levels/1/ready`,
      { method: "DELETE" }
    )
  }, [gameId, mutate])

  const drawNextLyric = useCallback(async () => {
    return mutate<LevelOneNextResponse>(
      `/api/v1/games/${encodeURIComponent(gameId)}/levels/1/next`,
      { method: "POST" }
    )
  }, [gameId, mutate])

  const passLyric = useCallback(async () => {
    return mutate<LevelOnePassResponse>(
      `/api/v1/games/${encodeURIComponent(gameId)}/levels/1/pass`,
      { method: "POST" }
    )
  }, [gameId, mutate])

  const answerLyric = useCallback(
    async (answer: string) => {
      return mutate<LevelOneAnswerResponse>(
        `/api/v1/games/${encodeURIComponent(gameId)}/levels/1/answer`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ answer }),
        }
      )
    },
    [gameId, mutate]
  )

  const finishLevelOne = useCallback(async () => {
    return mutate<LevelOneDoneResponse>(
      `/api/v1/games/${encodeURIComponent(gameId)}/levels/1/done`,
      { method: "POST" }
    )
  }, [gameId, mutate])

  const clearMutationError = useCallback(() => setMutationError(null), [])
  const retryTerminal = useCallback(async () => {
    await fetchSnapshot()
  }, [fetchSnapshot])

  return {
    inFlight,
    mutationError,
    serverOffsetMs,
    terminalError,
    snapshotError,
    setReadyForRound,
    waitForRound,
    drawNextLyric,
    passLyric,
    answerLyric,
    finishLevelOne,
    clearMutationError,
    retryTerminal,
  }
}
