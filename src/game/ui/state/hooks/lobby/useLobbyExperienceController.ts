"use client"

import { useState, type FormEvent } from "react"
import { useLobbyController } from "@/game/ui/state/hooks/lobby/useLobbyController"
import { useLobbyStateAction } from "@/game/ui/state/hooks/lobby/useLobbyStateAction"
import { useLobbyStateGame } from "@/game/ui/state/hooks/lobby/useLobbyStateGame"
import { useLobbyStatePlayer } from "@/game/ui/state/hooks/lobby/useLobbyStatePlayer"
import { useLobbyStateRemovalVote } from "@/game/ui/state/hooks/lobby/useLobbyStateRemovalVote"
import { useLobbyStateTeam } from "@/game/ui/state/hooks/lobby/useLobbyStateTeam"
import { getLobbyDisplayPlayers } from "@/game/ui/state/lobbyPlayers"

export function useLobbyExperienceController(
  gameId: string,
  initialPassword: string | null
) {
  const controller = useLobbyController(gameId, initialPassword)
  const gameState = useLobbyStateGame(initialPassword)
  const teamState = useLobbyStateTeam(controller.snapshot)
  const playerState = useLobbyStatePlayer(controller.snapshot)
  const action = useLobbyStateAction()
  const [readinessOverride, setReadinessOverride] = useState<boolean | null>(
    null
  )
  const identity = controller.identity
  const snapshot = controller.snapshot
  const removalVote = useLobbyStateRemovalVote({
    gameId,
    targetPlayerId: playerState.selectedPlayerId,
    callerPlayerId: identity?.playerId ?? null,
    fetchStatus: controller.getVoteStatus,
    revision: snapshot?.game.revision ?? null,
  })

  const displayPlayers = snapshot ? getLobbyDisplayPlayers(snapshot) : []
  const selectedTeam =
    snapshot?.teams.find((team) => team.teamId === teamState.selectedTeamId) ??
    null
  const selectedPlayer = snapshot
    ? ([
        ...displayPlayers.map((player) => ({
          player,
          team: player.teamId
            ? (snapshot.teams.find((team) => team.teamId === player.teamId) ??
              null)
            : null,
        })),
      ].find(
        (entry) => entry.player.playerId === playerState.selectedPlayerId
      ) ?? null)
    : null
  const localPlayer =
    displayPlayers.find((player) => player.playerId === identity?.playerId) ??
    null
  const localTeam = localPlayer?.teamId
    ? (snapshot?.teams.find((team) => team.teamId === localPlayer.teamId) ??
      null)
    : null

  async function approveSelectedRemoval(playerId: string) {
    await action.run(async () => {
      const result = await controller.approveRemoval(playerId)
      if (result === null) return
      playerState.setConfirmRemoval(false)
      await removalVote.refresh()
    })
  }

  async function retractSelectedRemoval(playerId: string) {
    await action.run(async () => {
      const result = await controller.retractRemoval(playerId)
      if (result === null) return
      playerState.setConfirmRetract(false)
      await removalVote.refresh()
    })
  }

  function submitPassword(event: FormEvent) {
    event.preventDefault()
    void action.run(() => controller.joinRoom(gameState.password))
  }

  function handleReadiness() {
    const ready = readinessOverride ?? localPlayer?.ready ?? false
    if (ready) {
      gameState.setWaitingOpen(true)
      return
    }

    setReadinessOverride(true)
    gameState.setWaitingOpen(true)
    void action.run(async () => {
      const result = await controller.setReady(true)
      if (result === null) setReadinessOverride(false)
    })
  }

  function submitCreateTeam(event: FormEvent) {
    event.preventDefault()
    void action.run(async () => {
      const result = await controller.createTeam(
        teamState.teamName.trim(),
        teamState.teamColor
      )
      if (result === null) return
      teamState.setCreateOpen(false)
      teamState.resetTeamForm()
    })
  }

  async function leaveSelectedTeam(teamId: string) {
    await action.run(async () => {
      const result = await controller.leaveTeam(teamId)
      if (result === null) return
      teamState.setConfirmLeaveTeam(false)
      teamState.setSelectedTeamId(null)
    })
  }

  async function leaveGame() {
    await action.run(async () => {
      const result = await controller.leaveGame()
      if (result) gameState.setConfirmLeaveGame(false)
    })
  }

  async function clearReadiness() {
    setReadinessOverride(false)
    gameState.setWaitingOpen(false)
    await action.run(async () => {
      const result = await controller.setReady(false)
      if (result === null) setReadinessOverride(true)
    })
  }

  return {
    controller,
    gameState,
    teamState,
    playerState,
    action,
    identity,
    snapshot,
    displayPlayers,
    removalVote,
    selectedTeam,
    selectedPlayer,
    localTeam,
    localPlayer,
    readinessOverride,
    approveSelectedRemoval,
    retractSelectedRemoval,
    submitPassword,
    handleReadiness,
    submitCreateTeam,
    leaveSelectedTeam,
    leaveGame,
    clearReadiness,
  }
}
