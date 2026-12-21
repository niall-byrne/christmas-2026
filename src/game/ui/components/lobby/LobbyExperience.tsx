"use client"

import { LobbyClaimScreen } from "@/game/ui/components/lobby/screens/LobbyClaimScreen"
import { LobbyLoadingScreen } from "@/game/ui/components/lobby/screens/LobbyLoadingScreen"
import type { LobbyOverviewScreenProps } from "@/game/ui/components/lobby/screens/LobbyOverviewScreen"
import { LobbyPasswordScreen } from "@/game/ui/components/lobby/screens/LobbyPasswordScreen"
import { LobbyPlayerDetailsScreen } from "@/game/ui/components/lobby/screens/LobbyPlayerDetailsScreen"
import { LobbyReadyScreen } from "@/game/ui/components/lobby/screens/LobbyReadyScreen"
import { LobbyRecoveryScreen } from "@/game/ui/components/lobby/screens/LobbyRecoveryScreen"
import { LobbyStartedScreen } from "@/game/ui/components/lobby/screens/LobbyStartedScreen"
import { LevelOneExperience } from "@/game/ui/components/levelOne/LevelOneExperience"
import { LevelTwoExperience } from "@/game/ui/components/levelTwo/LevelTwoExperience"
import { LevelThreeExperience } from "@/game/ui/components/levelThree/LevelThreeExperience"
import { LobbyTeamScreen } from "@/game/ui/components/lobby/screens/LobbyTeamScreen"
import { LobbyUnavailableScreen } from "@/game/ui/components/lobby/screens/LobbyUnavailableScreen"
import { useLobbyExperienceController } from "@/game/ui/state/hooks/lobby/useLobbyExperienceController"

export function LobbyExperience({
  gameId,
  initialPassword,
}: {
  gameId: string
  initialPassword: string | null
}) {
  const lobby = useLobbyExperienceController(gameId, initialPassword)
  const { controller, gameState, teamState, playerState, action } = lobby
  const inFlight = action.inFlight

  if (controller.view === "loading") return <LobbyLoadingScreen />

  if (controller.view === "unavailable") {
    return <LobbyUnavailableScreen onRetry={() => void controller.retry()} />
  }

  if (controller.view === "password") {
    return (
      <LobbyPasswordScreen
        password={gameState.password}
        passwordError={controller.passwordError}
        inFlight={inFlight}
        onPasswordChange={gameState.setPassword}
        onSubmit={lobby.submitPassword}
      />
    )
  }

  if (!lobby.snapshot || controller.view === "sync-error") {
    return (
      <LobbyRecoveryScreen
        inFlight={inFlight}
        onRetry={() => void action.run(controller.retry)}
      />
    )
  }

  if (lobby.snapshot.game.currentLevel === 3) {
    return (
      <LevelThreeExperience
        gameId={gameId}
        snapshot={lobby.snapshot}
        identity={lobby.identity}
      />
    )
  }

  if (lobby.snapshot.game.currentLevel === 1) {
    if (!lobby.identity) return <LobbyStartedScreen gameId={gameId} />
    return (
      <LevelOneExperience
        gameId={gameId}
        snapshot={lobby.snapshot}
        identity={lobby.identity}
      />
    )
  }

  if (lobby.snapshot.game.currentLevel === 2) {
    if (!lobby.identity) return <LobbyStartedScreen gameId={gameId} />
    return (
      <LevelTwoExperience
        gameId={gameId}
        snapshot={lobby.snapshot}
        identity={lobby.identity}
      />
    )
  }

  if (lobby.snapshot.game.currentLevel !== 0)
    return <LobbyStartedScreen gameId={gameId} />

  if (controller.view === "claim") {
    return (
      <LobbyClaimScreen
        names={controller.availableNames}
        error={controller.mutationError}
        inFlight={inFlight}
        onClaim={(name) => void action.run(() => controller.claimName(name))}
      />
    )
  }

  const team = lobby.selectedTeam
  if (team) {
    return (
      <LobbyTeamScreen
        team={team}
        players={lobby.displayPlayers.filter(
          (player) => player.teamId === team.teamId
        )}
        identity={lobby.identity}
        confirmLeave={teamState.confirmLeaveTeam}
        inFlight={inFlight}
        mutationError={controller.mutationError}
        onBack={() => teamState.setSelectedTeamId(null)}
        onPlayer={playerState.setSelectedPlayerId}
        onOpenLeave={() => teamState.setConfirmLeaveTeam(true)}
        onCloseLeave={() => teamState.setConfirmLeaveTeam(false)}
        onConfirmLeave={() => void lobby.leaveSelectedTeam(team.teamId)}
        gameId={gameId}
        password={gameState.password}
      />
    )
  }

  const selectedPlayer = lobby.selectedPlayer
  if (selectedPlayer) {
    const { player, team: playerTeam } = selectedPlayer
    return (
      <LobbyPlayerDetailsScreen
        player={player}
        team={playerTeam}
        isLocal={player.playerId === lobby.identity?.playerId}
        voteStatus={lobby.removalVote.status}
        voteStatusLoading={lobby.removalVote.loading}
        voteStatusError={lobby.removalVote.statusError}
        mutationError={controller.mutationError}
        inFlight={inFlight}
        confirmRemoval={playerState.confirmRemoval}
        confirmRetract={playerState.confirmRetract}
        confirmLeaveTeam={teamState.confirmLeaveTeam}
        onBack={() => playerState.setSelectedPlayerId(null)}
        onRetryStatus={() => void lobby.removalVote.refresh()}
        onOpenRemovalConfirm={() => playerState.setConfirmRemoval(true)}
        onOpenRetractConfirm={() => playerState.setConfirmRetract(true)}
        onCloseRemovalConfirm={() => playerState.setConfirmRemoval(false)}
        onCloseRetractConfirm={() => playerState.setConfirmRetract(false)}
        onOpenLeaveTeam={() => teamState.setConfirmLeaveTeam(true)}
        onCloseLeaveTeam={() => teamState.setConfirmLeaveTeam(false)}
        onConfirmLeaveTeam={() =>
          playerTeam
            ? void lobby.leaveSelectedTeam(playerTeam.teamId)
            : undefined
        }
        onApproveRemoval={() =>
          void lobby.approveSelectedRemoval(player.playerId)
        }
        onRetractRemoval={() =>
          void lobby.retractSelectedRemoval(player.playerId)
        }
        gameId={gameId}
        password={gameState.password}
      />
    )
  }

  const overview: LobbyOverviewScreenProps = {
    gameId,
    snapshot: lobby.snapshot,
    identity: lobby.identity,
    availableNames: controller.availableNames,
    canClaimName: controller.view === "ready",
    mutationError:
      teamState.createOpen ||
      gameState.waitingOpen ||
      gameState.confirmLeaveGame
        ? null
        : controller.mutationError,
    inFlight,
    countdown: controller.countdown,
    countdownAnnouncement: controller.countdownAnnouncement,
    onCreateTeam: () => teamState.setCreateOpen(true),
    onSelectTeam: teamState.setSelectedTeamId,
    onSelectPlayer: playerState.setSelectedPlayerId,
    onJoinTeam: (teamId) => void action.run(() => controller.joinTeam(teamId)),
    onClaim: (name) => void action.run(() => controller.claimName(name)),
  }

  const readiness = lobby.identity
    ? lobby.localTeam
      ? lobby.localPlayer?.ready
        ? "waiting"
        : "ready"
      : null
    : null

  return (
    <LobbyReadyScreen
      overview={overview}
      readiness={readiness}
      inFlight={inFlight}
      mutationError={controller.mutationError}
      waitingOpen={gameState.waitingOpen}
      password={gameState.password}
      createTeamOpen={teamState.createOpen}
      leaveGameOpen={gameState.confirmLeaveGame}
      teamName={teamState.teamName}
      teamColor={teamState.teamColor}
      onReadiness={() => void lobby.handleReadiness()}
      onCloseWaiting={() => gameState.setWaitingOpen(false)}
      onClearReadiness={() => void lobby.clearReadiness()}
      onCloseCreateTeam={() => teamState.setCreateOpen(false)}
      onTeamNameChange={teamState.setTeamName}
      onTeamColorChange={teamState.setTeamColor}
      onSubmitCreateTeam={lobby.submitCreateTeam}
      onOpenLeaveGame={() => gameState.setConfirmLeaveGame(true)}
      onCloseLeaveGame={() => gameState.setConfirmLeaveGame(false)}
      onConfirmLeaveGame={() => void lobby.leaveGame()}
    />
  )
}
