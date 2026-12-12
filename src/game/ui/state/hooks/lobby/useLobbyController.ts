"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { ApiErrorCode } from "@/contracts/game/api/data/error"
import type { GameReadResponse } from "@/contracts/game/api/data/game"
import type { PlayerRemovalVoteStatusResponse } from "@/contracts/game/api/data/player"
import { gameClientState } from "@/game/ui/state/clientState"
import { useGameState } from "@/game/ui/state/hooks/useGameState"
import { gameSoundEvents } from "@/game/ui/sound/gameSoundEventGenerator"
import { lobbyCopy } from "@/game/ui/strings/lobby"

export type LobbyIdentity = {
  playerId: string
  name: string
  teamId: string | null
}
export type LobbyView =
  "loading" | "password" | "claim" | "ready" | "unavailable" | "sync-error"

const identityKey = (gameId: string) => `lobby.identity.${gameId}`

async function readError(response: Response): Promise<string> {
  try {
    const body: unknown = await response.json()
    if (
      typeof body === "object" &&
      body !== null &&
      "message" in body &&
      typeof body.message === "string"
    )
      return body.message
  } catch {}
  return `Request failed (${response.status}).`
}

async function isGameRevisionConflict(response: Response): Promise<boolean> {
  try {
    const body: unknown = await response.clone().json()
    return (
      typeof body === "object" &&
      body !== null &&
      "error" in body &&
      body.error === ApiErrorCode.GAME_REVISION_CONFLICT
    )
  } catch {
    return false
  }
}

export function hasLobbyConsensus(snapshot: GameReadResponse): boolean {
  if (snapshot.level !== 0) return false
  if (snapshot.teams.length === 0) return false
  if (snapshot.unassignedPlayers.length !== 0) return false
  if (!snapshot.teams.every((team) => team.players.length === 2)) return false
  return snapshot.teams
    .flatMap((team) => team.players)
    .every((player) => player.ready)
}

export function useLobbyController(
  gameId: string,
  initialPassword: string | null
) {
  const [roomAuthorized, setRoomAuthorized] = useState(false)
  const subscriptionSnapshot = useGameState(gameId, roomAuthorized)
  const [fetchedSnapshot, setFetchedSnapshot] =
    useState<GameReadResponse | null>(null)
  const snapshot = subscriptionSnapshot ?? fetchedSnapshot
  const [identity, setIdentity] = useState<LobbyIdentity | null>(null)
  const [view, setView] = useState<LobbyView>("loading")
  const [passwordError, setPasswordError] = useState<string | null>(null)
  const [mutationError, setMutationError] = useState<string | null>(null)
  const [joining, setJoining] = useState(false)
  const [countdown, setCountdown] = useState<number | null>(null)
  const [countdownAnnouncement, setCountdownAnnouncement] = useState("")
  const [countdownAttempt, setCountdownAttempt] = useState(0)
  const latestRevision = useRef<number | null>(null)
  const initialPasswordAttempted = useRef(false)
  const initialSnapshotWasUnauthorized = useRef(false)
  const reportMutationError = useCallback(
    (message: string) => {
      gameSoundEvents.error(gameId)
      setMutationError(message)
    },
    [gameId]
  )
  const reportSyncError = useCallback(() => {
    gameSoundEvents.error(gameId)
    setView("sync-error")
  }, [gameId])

  useEffect(() => {
    if (subscriptionSnapshot)
      latestRevision.current = subscriptionSnapshot.revision
  }, [subscriptionSnapshot])

  const storeIdentity = useCallback(
    (value: LobbyIdentity) => {
      setIdentity(value)
      localStorage.setItem(identityKey(gameId), JSON.stringify(value))
    },
    [gameId]
  )

  const clearIdentity = useCallback(() => {
    setIdentity(null)
    localStorage.removeItem(identityKey(gameId))
  }, [gameId])

  const fetchSnapshot = useCallback(async () => {
    try {
      const response = await fetch(
        `/api/v1/games/${encodeURIComponent(gameId)}`
      )
      if (response.status === 401) {
        initialSnapshotWasUnauthorized.current = true
        setRoomAuthorized(false)
        setView("password")
        return null
      }
      initialSnapshotWasUnauthorized.current = false
      if (response.status === 404) {
        setRoomAuthorized(false)
        setView("unavailable")
        return null
      }
      if (!response.ok) {
        setRoomAuthorized(false)
        reportSyncError()
        return null
      }
      const value: unknown = await response.json()
      if (typeof value === "object" && value !== null) {
        gameClientState.applySnapshot(value)
      }
      const refreshed = gameClientState.getSnapshot(gameId)
      if (refreshed) {
        setFetchedSnapshot(refreshed)
        latestRevision.current = refreshed.revision
        setRoomAuthorized(true)
      }
      return refreshed
    } catch {
      setRoomAuthorized(false)
      reportSyncError()
      return null
    }
  }, [gameId, reportSyncError])

  const restoreIdentity = useCallback(
    async (currentSnapshot: GameReadResponse) => {
      try {
        const response = await fetch(
          `/api/v1/games/${encodeURIComponent(gameId)}/players/me`
        )
        if (response.status === 401) {
          clearIdentity()
          setView("claim")
          return
        }
        if (!response.ok) {
          reportSyncError()
          return
        }
        const value = (await response.json()) as LobbyIdentity
        const exists =
          currentSnapshot.teams.some((team) =>
            team.players.some((player) => player.playerId === value.playerId)
          ) ||
          currentSnapshot.unassignedPlayers.some(
            (player) => player.playerId === value.playerId
          )
        if (!exists) {
          clearIdentity()
          setView("claim")
          return
        }
        storeIdentity(value)
        setView("ready")
      } catch {
        reportSyncError()
      }
    },
    [clearIdentity, gameId, reportSyncError, storeIdentity]
  )

  useEffect(() => {
    if (!identity || !snapshot) return
    const stillExists =
      snapshot.teams.some((team) =>
        team.players.some((player) => player.playerId === identity.playerId)
      ) ||
      snapshot.unassignedPlayers.some(
        (player) => player.playerId === identity.playerId
      )
    queueMicrotask(() => {
      if (!stillExists) {
        clearIdentity()
        setView("claim")
      } else {
        const localTeamId =
          snapshot.teams.find((team) =>
            team.players.some((player) => player.playerId === identity.playerId)
          )?.teamId ?? null
        if (identity.teamId !== localTeamId)
          storeIdentity({ ...identity, teamId: localTeamId })
      }
    })
  }, [clearIdentity, identity, snapshot, storeIdentity])

  const joinRoom = useCallback(
    async (password: string) => {
      setJoining(true)
      setPasswordError(null)
      try {
        const response = await fetch(
          `/api/v1/games/${encodeURIComponent(gameId)}/join`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ password }),
          }
        )
        if (!response.ok) {
          const message =
            response.status === 401
              ? "The room password is incorrect."
              : await readError(response)
          gameSoundEvents.error(gameId)
          setPasswordError(message)
          return
        }
        const loaded = await fetchSnapshot()
        if (loaded) await restoreIdentity(loaded)
      } finally {
        setJoining(false)
      }
    },
    [fetchSnapshot, gameId, restoreIdentity]
  )

  useEffect(() => {
    let cancelled = false
    void (async () => {
      const loaded = await fetchSnapshot()
      if (cancelled) return
      if (!loaded) {
        if (
          initialSnapshotWasUnauthorized.current &&
          initialPassword &&
          !initialPasswordAttempted.current
        ) {
          initialPasswordAttempted.current = true
          await joinRoom(initialPassword)
          const currentUrl = new URL(window.location.href)
          currentUrl.searchParams.delete("password")
          window.history.replaceState(window.history.state, "", currentUrl)
        }
        return
      }
      await restoreIdentity(loaded)
    })()
    return () => {
      cancelled = true
    }
  }, [fetchSnapshot, initialPassword, joinRoom, restoreIdentity])

  const retry = useCallback(async () => {
    const loaded = await fetchSnapshot()
    if (loaded) {
      await restoreIdentity(loaded)
      if (hasLobbyConsensus(loaded))
        setCountdownAttempt((attempt) => attempt + 1)
    }
    return loaded
  }, [fetchSnapshot, restoreIdentity])

  const claimName = useCallback(
    async (name: string) => {
      setMutationError(null)
      const response = await fetch(
        `/api/v1/games/${encodeURIComponent(gameId)}/players`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name }),
        }
      )
      if (!response.ok) {
        reportMutationError(await readError(response))
        return false
      }
      const value = (await response.json()) as LobbyIdentity
      const currentSnapshot = await fetchSnapshot()
      if (!currentSnapshot) return false
      storeIdentity(value)
      setView("ready")
      return true
    },
    [fetchSnapshot, gameId, reportMutationError, storeIdentity]
  )

  const mutate = useCallback(
    async (path: string, options?: RequestInit) => {
      setMutationError(null)
      let response: Response
      try {
        response = await fetch(path, options)
      } catch (error) {
        reportMutationError(
          error instanceof Error ? error.message : lobbyCopy.unexpectedError
        )
        return null
      }
      if (!response.ok) {
        reportMutationError(await readError(response))
        return null
      }
      await fetchSnapshot()
      return (await response.json()) as unknown
    },
    [fetchSnapshot, reportMutationError]
  )

  const createTeam = useCallback(
    async (name: string, color: string) =>
      mutate(`/api/v1/games/${encodeURIComponent(gameId)}/teams`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, color }),
      }),
    [gameId, mutate]
  )

  const joinTeam = useCallback(
    async (teamId: string) =>
      mutate(
        `/api/v1/games/${encodeURIComponent(gameId)}/teams/${encodeURIComponent(teamId)}/players`,
        { method: "POST" }
      ),
    [gameId, mutate]
  )

  const leaveTeam = useCallback(
    async (teamId: string) =>
      mutate(
        `/api/v1/games/${encodeURIComponent(gameId)}/teams/${encodeURIComponent(teamId)}/players`,
        { method: "DELETE" }
      ),
    [gameId, mutate]
  )

  const setReady = useCallback(
    async (ready: boolean) =>
      mutate(`/api/v1/games/${encodeURIComponent(gameId)}/players/ready`, {
        method: ready ? "POST" : "DELETE",
      }),
    [gameId, mutate]
  )

  const leaveGame = useCallback(async () => {
    const result = await mutate(
      `/api/v1/games/${encodeURIComponent(gameId)}/players`,
      { method: "DELETE" }
    )
    if (result !== null) {
      clearIdentity()
      setView("claim")
      return true
    }
    return false
  }, [clearIdentity, gameId, mutate])

  const getVoteStatus = useCallback(
    async (
      targetPlayerId: string
    ): Promise<PlayerRemovalVoteStatusResponse | null> => {
      const response = await fetch(
        `/api/v1/games/${encodeURIComponent(gameId)}/players/${encodeURIComponent(targetPlayerId)}/remove-vote`
      )
      if (!response.ok) throw new Error(await readError(response))
      return (await response.json()) as PlayerRemovalVoteStatusResponse
    },
    [gameId]
  )

  const approveRemoval = useCallback(
    async (targetPlayerId: string) =>
      mutate(
        `/api/v1/games/${encodeURIComponent(gameId)}/players/${encodeURIComponent(targetPlayerId)}/remove-vote`,
        { method: "POST" }
      ),
    [gameId, mutate]
  )

  const retractRemoval = useCallback(
    async (targetPlayerId: string) =>
      mutate(
        `/api/v1/games/${encodeURIComponent(gameId)}/players/${encodeURIComponent(targetPlayerId)}/remove-vote`,
        { method: "DELETE" }
      ),
    [gameId, mutate]
  )

  const consensus = useMemo(
    () => (snapshot ? hasLobbyConsensus(snapshot) : false),
    [snapshot]
  )

  useEffect(() => {
    if (!consensus) {
      const clearTimer = window.setTimeout(() => setCountdown(null), 0)
      return () => window.clearTimeout(clearTimer)
    }

    const startTimer = window.setTimeout(() => {
      setCountdown(15)
      setCountdownAnnouncement(
        "Lobby consensus reached. Game starts in 15 seconds."
      )
      gameSoundEvents.countdownTick(gameId, 15)
    }, 0)
    const startedAt = Date.now()
    let lastSoundCountdown = 15
    const timer = window.setInterval(() => {
      const remaining = Math.max(
        0,
        15 - Math.floor((Date.now() - startedAt) / 1000)
      )
      setCountdown(remaining)
      if (remaining !== lastSoundCountdown) {
        gameSoundEvents.countdownTick(gameId, remaining)
        lastSoundCountdown = remaining
      }
      if (remaining === 10 || remaining === 5)
        setCountdownAnnouncement(`Game starts in ${remaining} seconds.`)
      if (remaining === 0) {
        window.clearInterval(timer)
        void (async () => {
          try {
            const response = await fetch(
              `/api/v1/games/${encodeURIComponent(gameId)}`,
              {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  level: 1,
                  expectedRevision: latestRevision.current,
                }),
              }
            )
            if (response.ok) {
              await fetchSnapshot()
              return
            }
            if (await isGameRevisionConflict(response)) {
              const latest = await fetchSnapshot()
              if (!latest || !hasLobbyConsensus(latest)) return
              setCountdown(null)
              setCountdownAttempt((attempt) => attempt + 1)
              return
            }
            setCountdown(null)
            reportSyncError()
          } catch {
            setCountdown(null)
            reportSyncError()
          }
        })()
      }
    }, 250)
    return () => {
      window.clearTimeout(startTimer)
      window.clearInterval(timer)
    }
  }, [consensus, countdownAttempt, fetchSnapshot, gameId, reportSyncError])

  const availableNames = useMemo(() => {
    if (!snapshot) return []
    const claimed = new Set([
      ...snapshot.teams.flatMap((team) =>
        team.players.map((player) => player.name)
      ),
      ...snapshot.unassignedPlayers.map((player) => player.name),
    ])
    return snapshot.recipients.filter((name) => !claimed.has(name))
  }, [snapshot])

  return {
    snapshot,
    identity,
    view,
    passwordError,
    mutationError,
    joining,
    countdown,
    countdownAnnouncement,
    availableNames,
    consensus,
    joinRoom,
    claimName,
    createTeam,
    joinTeam,
    leaveTeam,
    setReady,
    leaveGame,
    getVoteStatus,
    approveRemoval,
    retractRemoval,
    retry,
  }
}
