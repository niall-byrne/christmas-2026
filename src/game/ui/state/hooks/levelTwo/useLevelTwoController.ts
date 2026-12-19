"use client"

import { useLevelTwoMutation } from "@/game/ui/state/hooks/levelTwo/useLevelTwoMutation"
import { useLevelTwoReady } from "@/game/ui/state/hooks/levelTwo/useLevelTwoReady"
import { useLevelTwoRole } from "@/game/ui/state/hooks/levelTwo/useLevelTwoRole"
import { useLevelTwoPlanter } from "@/game/ui/state/hooks/levelTwo/useLevelTwoPlanter"
import { useLevelTwoDecorator } from "@/game/ui/state/hooks/levelTwo/useLevelTwoDecorator"
import { useLevelTwoDone } from "@/game/ui/state/hooks/levelTwo/useLevelTwoDone"

export function useLevelTwoController(gameId: string) {
  const mutation = useLevelTwoMutation(gameId)
  const ready = useLevelTwoReady(gameId, mutation.mutate)
  const role = useLevelTwoRole(gameId, mutation.mutate)
  const runPlanterAction = useLevelTwoPlanter(gameId, mutation.mutate)
  const runDecoratorAction = useLevelTwoDecorator(gameId, mutation.mutate)
  const finishLevelTwo = useLevelTwoDone(gameId, mutation.mutate)

  return {
    inFlight: mutation.inFlight,
    mutationError: mutation.mutationError,
    serverOffsetMs: mutation.serverOffsetMs,
    snapshotError: mutation.snapshotError,
    terminalError: mutation.terminalError,
    setReadyForRound: ready.setReadyForRound,
    waitForRound: ready.waitForRound,
    selectRole: role.selectRole,
    deselectRole: role.deselectRole,
    runPlanterAction,
    runDecoratorAction,
    finishLevelTwo,
    retryTerminal: mutation.retryTerminal,
  }
}
