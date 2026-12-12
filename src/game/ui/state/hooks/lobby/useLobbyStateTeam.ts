"use client"

import { useCallback, useEffect, useState } from "react"
import type { GameReadResponse } from "@/contracts/game/api/data/game"
import { lobbyTeamColors } from "@/game/ui/strings/lobby"

export function useLobbyStateTeam(snapshot: GameReadResponse | null) {
  const [selectedTeamId, setSelectedTeamId] = useState<string | null>(null)
  const [createOpen, setCreateOpen] = useState(false)
  const [teamName, setTeamName] = useState("")
  const [teamColor, setTeamColor] = useState<string>(lobbyTeamColors[0].value)
  const [confirmLeaveTeam, setConfirmLeaveTeam] = useState(false)

  useEffect(() => {
    if (
      selectedTeamId &&
      !snapshot?.teams.some((team) => team.teamId === selectedTeamId)
    ) {
      queueMicrotask(() => setSelectedTeamId(null))
    }
  }, [selectedTeamId, snapshot])

  const resetTeamForm = useCallback(() => {
    setTeamName("")
    setTeamColor(lobbyTeamColors[0].value)
  }, [])

  return {
    selectedTeamId,
    setSelectedTeamId,
    createOpen,
    setCreateOpen,
    teamName,
    setTeamName,
    teamColor,
    setTeamColor,
    confirmLeaveTeam,
    setConfirmLeaveTeam,
    resetTeamForm,
  }
}
