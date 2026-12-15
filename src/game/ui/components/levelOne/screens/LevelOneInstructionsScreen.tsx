"use client"

import { LevelInstructionsScreen } from "@/game/ui/components/common/levels/LevelInstructionsScreen"
import { levelOneCopy } from "@/game/ui/strings/levelOne"

export function LevelOneInstructionsScreen({
  ready,
  inFlight,
  mutationError,
  onReady,
  onWait,
  countdownEndsAt,
  serverOffsetMs,
}: {
  ready: boolean | null
  inFlight: boolean
  mutationError: string | null
  onReady: () => void
  onWait: () => void
  countdownEndsAt?: string | null
  serverOffsetMs?: number
}) {
  return (
    <LevelInstructionsScreen
      title={levelOneCopy.title}
      instructionsTitle={levelOneCopy.instructionsTitle}
      instructionsLabel="Level 1 instructions"
      ready={ready}
      inFlight={inFlight}
      mutationError={mutationError}
      readyLabel={levelOneCopy.ready}
      waitingLabel={levelOneCopy.waiting}
      workingLabel={levelOneCopy.advancing}
      loadingLabel={levelOneCopy.loadingReadiness}
      countdownEndsAt={countdownEndsAt}
      serverOffsetMs={serverOffsetMs}
      onReady={onReady}
      onWait={onWait}
    >
      <p className="font-semibold">{levelOneCopy.instructionsIntro}</p>
      <p>{levelOneCopy.instructionsDraw}</p>
      <p>{levelOneCopy.instructionsScoring}</p>
      <p>{levelOneCopy.instructionsPassing}</p>
      <p>{levelOneCopy.instructionsTeamwork}</p>
    </LevelInstructionsScreen>
  )
}
