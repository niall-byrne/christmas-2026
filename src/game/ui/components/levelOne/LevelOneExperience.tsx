"use client"

import type { ReactNode } from "react"
import type { GameReadResponse } from "@/contracts/game/api/data/game"
import type { LobbyIdentity } from "@/game/ui/state/hooks/lobby/useLobbyController"
import { useLevelOneController } from "@/game/ui/state/hooks/levelOne/useLevelOneController"
import { useLevelOneReady } from "@/game/ui/state/hooks/levelOne/useLevelOneReady"
import { LevelOneInstructionsScreen } from "@/game/ui/components/levelOne/screens/LevelOneInstructionsScreen"
import { LevelOneGameplayScreen } from "@/game/ui/components/levelOne/screens/LevelOneGameplayScreen"
import { LevelOneRecapScreen } from "@/game/ui/components/levelOne/screens/LevelOneRecapScreen"
import { LobbyUnavailableScreen } from "@/game/ui/components/lobby/screens/LobbyUnavailableScreen"
import { LobbyRecoveryScreen } from "@/game/ui/components/lobby/screens/LobbyRecoveryScreen"
import { GameMessageToastStack } from "@/game/ui/components/messages/GameMessageToastStack"

export function LevelOneExperience({
  gameId,
  snapshot,
  identity,
}: {
  gameId: string
  snapshot: GameReadResponse
  identity: LobbyIdentity
}) {
  const controller = useLevelOneController(gameId)
  const levelOne = snapshot.levels[1]
  const readiness = useLevelOneReady(
    levelOne?.readinessByPlayerId[identity.playerId] ?? null,
    controller.setReadyForRound,
    controller.waitForRound
  )
  const withMessages = (screen: ReactNode) => (
    <>
      {screen}
      <GameMessageToastStack gameId={gameId} />
    </>
  )

  if (controller.snapshotError) {
    return (
      <LobbyRecoveryScreen
        inFlight={controller.inFlight}
        onRetry={() => void controller.retryTerminal()}
      />
    )
  }

  if (controller.terminalError) {
    return (
      <LobbyUnavailableScreen onRetry={() => void controller.retryTerminal()} />
    )
  }

  if (!levelOne) {
    return withMessages(
      <LevelOneInstructionsScreen
        gameId={gameId}
        identityLabel={identity.name}
        ready={readiness.ready}
        inFlight={controller.inFlight}
        mutationError={controller.mutationError}
        onReady={() => void readiness.setReadyForRound()}
        onWait={() => void readiness.waitForRound()}
        countdownEndsAt={null}
        serverOffsetMs={controller.serverOffsetMs}
      />
    )
  }

  if (
    levelOne.roundStatus === "level_instructions" ||
    levelOne.roundStatus === "level_countdown"
  ) {
    return withMessages(
      <LevelOneInstructionsScreen
        gameId={gameId}
        identityLabel={identity.name}
        ready={readiness.ready}
        inFlight={controller.inFlight}
        mutationError={controller.mutationError}
        onReady={() => void readiness.setReadyForRound()}
        onWait={() => void readiness.waitForRound()}
        countdownEndsAt={
          levelOne.roundStatus === "level_countdown"
            ? levelOne.roundEndsAt
            : null
        }
        serverOffsetMs={controller.serverOffsetMs}
      />
    )
  }

  if (levelOne.roundStatus === "level_complete") {
    return withMessages(
      <LevelOneRecapScreen
        snapshot={snapshot}
        identity={identity}
        inFlight={controller.inFlight}
        mutationError={controller.mutationError}
        onDone={() => void controller.finishLevelOne()}
      />
    )
  }

  return withMessages(
    <LevelOneGameplayScreen
      gameId={gameId}
      snapshot={snapshot}
      identity={identity}
      serverOffsetMs={controller.serverOffsetMs}
      inFlight={controller.inFlight}
      mutationError={controller.mutationError}
      onDraw={controller.drawNextLyric}
      onPass={controller.passLyric}
      onAnswer={controller.answerLyric}
    />
  )
}
