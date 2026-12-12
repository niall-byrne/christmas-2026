"use client"

import type { FormEvent } from "react"
import { useLobbyController } from "@/game/ui/state/hooks/lobby/useLobbyController"
import { useLobbyStateAction } from "@/game/ui/state/hooks/lobby/useLobbyStateAction"
import { useLobbyStateGame } from "@/game/ui/state/hooks/lobby/useLobbyStateGame"
import { useLobbyStatePlayer } from "@/game/ui/state/hooks/lobby/useLobbyStatePlayer"
import { useLobbyStateRemovalVote } from "@/game/ui/state/hooks/lobby/useLobbyStateRemovalVote"
import { useLobbyStateTeam } from "@/game/ui/state/hooks/lobby/useLobbyStateTeam"

export function useLobbyExperienceController(
  gameId: string,
  initialPassword: string | null
) {
  const controller = useLobbyController(gameId, initialPassword)
  const gameState = useLobbyStateGame(initialPassword)
  const teamState = useLobbyStateTeam(controller.snapshot)
  const playerState = useLobbyStatePlayer(controller.snapshot)
  const action = useLobbyStateAction()
  const identity = controller.identity
  const snapshot = controller.snapshot
  const removalVote = useLobbyStateRemovalVote({
    gameId,
    targetPlayerId: playerState.selectedPlayerId,
    callerPlayerId: identity?.playerId ?? null,
    fetchStatus: controller.getVoteStatus,
    revision: snapshot?.revision ?? null,
  })

  const selectedTeam =
    snapshot?.teams.find((team) => team.teamId === teamState.selectedTeamId) ??
    null
  const selectedPlayer = snapshot
    ? ([
        ...snapshot.teams.flatMap((team) =>
          team.players.map((player) => ({ player, team }))
        ),
        ...snapshot.unassignedPlayers.map((player) => ({
          player,
          team: null,
        })),
      ].find(
        (entry) => entry.player.playerId === playerState.selectedPlayerId
      ) ?? null)
    : null
  const localTeam = identity
    ? (snapshot?.teams.find((team) =>
        team.players.some((player) => player.playerId === identity.playerId)
      ) ?? null)
    : null
  const localPlayer =
    localTeam?.players.find(
      (player) => player.playerId === identity?.playerId
    ) ??
    snapshot?.unassignedPlayers.find(
      (player) => player.playerId === identity?.playerId
    ) ??
    null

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
    if (localPlayer?.ready) {
      gameState.setWaitingOpen(true)
    } else {
      void action.run(async () => {
        const result = await controller.setReady(true)
        if (result !== null) gameState.setWaitingOpen(true)
      })
    }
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
    await action.run(async () => {
      const result = await controller.setReady(false)
      if (result === null) return
      gameState.setWaitingOpen(false)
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
    removalVote,
    selectedTeam,
    selectedPlayer,
    localTeam,
    localPlayer,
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
