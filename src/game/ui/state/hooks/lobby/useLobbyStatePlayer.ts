"use client"

import { useEffect, useState } from "react"
import type { GameReadResponse } from "@/contracts/game/api/data/game"

export function useLobbyStatePlayer(snapshot: GameReadResponse | null) {
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null)
  const [confirmRemoval, setConfirmRemoval] = useState(false)
  const [confirmRetract, setConfirmRetract] = useState(false)

  useEffect(() => {
    if (!selectedPlayerId || !snapshot) return

    const exists =
      snapshot.teams.some((team) =>
        team.players.some((player) => player.playerId === selectedPlayerId)
      ) ||
      snapshot.unassignedPlayers.some(
        (player) => player.playerId === selectedPlayerId
      )
    if (!exists) queueMicrotask(() => setSelectedPlayerId(null))
  }, [selectedPlayerId, snapshot])

  return {
    selectedPlayerId,
    setSelectedPlayerId,
    confirmRemoval,
    setConfirmRemoval,
    confirmRetract,
    setConfirmRetract,
  }
}
