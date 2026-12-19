"use client"

import type { GameReadResponse } from "@/contracts/game/api/data/game"
import type { LobbyIdentity } from "@/game/ui/state/hooks/lobby/useLobbyController"
import { useLevelTwoController } from "@/game/ui/state/hooks/levelTwo/useLevelTwoController"
import { LevelTwoInstructionsScreen } from "@/game/ui/components/levelTwo/screens/LevelTwoInstructionsScreen"
import { LevelTwoGameplayScreen } from "@/game/ui/components/levelTwo/screens/LevelTwoGameplayScreen"
import { LevelTwoRecapScreen } from "@/game/ui/components/levelTwo/screens/LevelTwoRecapScreen"
import { LobbyUnavailableScreen } from "@/game/ui/components/lobby/screens/LobbyUnavailableScreen"
import { LobbyRecoveryScreen } from "@/game/ui/components/lobby/screens/LobbyRecoveryScreen"

export function LevelTwoExperience({
  gameId,
  snapshot,
  identity,
}: {
  gameId: string
  snapshot: GameReadResponse
  identity: LobbyIdentity
}) {
  const controller = useLevelTwoController(gameId)
  const levelTwo = snapshot.levels[2]
  const ready = levelTwo?.readinessByPlayerId[identity.playerId] ?? null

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

  if (
    !levelTwo ||
    levelTwo.roundStatus === "level_instructions" ||
    levelTwo.roundStatus === "level_countdown"
  ) {
    return (
      <LevelTwoInstructionsScreen
        snapshot={snapshot}
        identity={identity}
        levelTwo={levelTwo}
        ready={ready}
        inFlight={controller.inFlight}
        mutationError={controller.mutationError}
        serverOffsetMs={controller.serverOffsetMs}
        onReady={() => void controller.setReadyForRound()}
        onWait={() => void controller.waitForRound()}
        onSelectRole={(role) => void controller.selectRole(role)}
        onDeselectRole={() => void controller.deselectRole()}
      />
    )
  }

  if (levelTwo.roundStatus === "level_complete") {
    return (
      <LevelTwoRecapScreen
        snapshot={snapshot}
        identity={identity}
        inFlight={controller.inFlight}
        mutationError={controller.mutationError}
        onDone={() => void controller.finishLevelTwo()}
      />
    )
  }

  return (
    <LevelTwoGameplayScreen
      snapshot={snapshot}
      identity={identity}
      levelTwo={levelTwo}
      serverOffsetMs={controller.serverOffsetMs}
      inFlight={controller.inFlight}
      mutationError={controller.mutationError}
      onPlanterAction={controller.runPlanterAction}
      onDecoratorAction={controller.runDecoratorAction}
    />
  )
}
