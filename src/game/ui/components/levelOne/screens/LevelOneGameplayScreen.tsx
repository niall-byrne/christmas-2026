"use client"

import { useLevelOneAnswer } from "@/game/ui/state/hooks/levelOne/useLevelOneAnswer"
import { useLevelOnePass } from "@/game/ui/state/hooks/levelOne/useLevelOnePass"
import { useLevelOneTimer } from "@/game/ui/state/hooks/levelOne/useLevelOneTimer"
import type { GameReadResponse } from "@/contracts/game/api/data/game"
import type { LevelOnePassResponse } from "@/contracts/game/api/data/levelOne"
import type { LobbyIdentity } from "@/game/ui/state/hooks/lobby/useLobbyController"
import { Button } from "@/ui/components/primitives/button"
import { Input } from "@/ui/components/primitives/input"
import { GameScreenShell } from "@/game/ui/components/common/GameScreenShell"
import { GameConfirmationDialog } from "@/game/ui/components/common/GameConfirmationDialog"
import { levelOneCopy, levelOneSpeedTier } from "@/game/ui/strings/levelOne"
import { gameSoundEvents } from "@/game/ui/sound/gameSoundEventGenerator"
import { useLevelOneLyricFocus } from "@/game/ui/state/hooks/levelOne/useLevelOneLyricFocus"
import { LevelOneFeedbackToast } from "@/game/ui/components/levelOne/screens/LevelOneFeedbackToast"

export function LevelOneGameplayScreen({
  gameId,
  snapshot,
  identity,
  serverOffsetMs,
  inFlight,
  mutationError,
  onDraw,
  onPass,
  onAnswer,
}: {
  gameId: string
  snapshot: GameReadResponse
  identity: LobbyIdentity
  serverOffsetMs: number
  inFlight: boolean
  mutationError: string | null
  onDraw: () => Promise<unknown>
  onPass: () => Promise<LevelOnePassResponse | null>
  onAnswer: (answer: string) => Promise<{
    correct: boolean
    award: number
    teamScore: number
    tier: string | null
  } | null>
}) {
  const levelOne = snapshot.levels[1]
  const localPlayer = levelOne?.players[identity.playerId]
  const localTeam = identity.teamId
    ? snapshot.teams.find((team) => team.teamId === identity.teamId)
    : null
  const teammates = snapshot.players.filter(
    (player) =>
      player.playerId !== identity.playerId && player.teamId === identity.teamId
  )
  const timer = useLevelOneTimer(snapshot, serverOffsetMs)
  const answerState = useLevelOneAnswer(gameId, onAnswer, onDraw)
  const passState = useLevelOnePass(onPass, onDraw)
  const { answer, setAnswer, answerError, feedback, submitAnswer } = answerState

  const activeLyric = localPlayer?.activeLyric ?? null
  const activeLyricId = activeLyric?.id ?? null
  const activeLyricDrawnAt = activeLyric?.drawnAt ?? null
  const elapsedSeconds = activeLyric
    ? Math.max(0, (timer.nowMs - Date.parse(activeLyric.drawnAt)) / 1000)
    : 0
  const tier = activeLyric ? levelOneSpeedTier(elapsedSeconds) : null

  const { answerInputRef, lyricPromptRef } = useLevelOneLyricFocus({
    activeLyricId,
    activeLyricDrawnAt,
    inFlight,
  })

  const countdown = (
    <div
      aria-live="polite"
      className={
        timer.countdownVariant === "urgent"
          ? "rounded-lg border-2 border-red-950 bg-red-100 px-3 py-2 text-base font-black text-red-950"
          : "rounded-lg border-2 border-foreground px-3 py-2 text-base font-black"
      }
    >
      {timer.countdownText}
    </div>
  )

  const playerStats = (
    <div
      className="flex items-center gap-2 text-xs font-bold sm:text-sm"
      aria-label={levelOneCopy.playerStatsLabel}
    >
      <span className="rounded-lg border px-2 py-2">
        {levelOneCopy.playerStats(
          levelOneCopy.localIdentity,
          levelOne?.players[identity.playerId]?.answeredLyricIds.length ?? 0
        )}
      </span>
      {teammates.map((player) => (
        <span key={player.playerId} className="rounded-lg border px-2 py-2">
          {levelOneCopy.playerStats(
            player.name,
            levelOne?.players[player.playerId]?.answeredLyricIds.length ?? 0
          )}
        </span>
      ))}
    </div>
  )

  return (
    <GameScreenShell
      title={levelOneCopy.title}
      identityLabel={identity.name}
      headerLeftStatus={playerStats}
      headerStatus={countdown}
    >
      <LevelOneFeedbackToast message={feedback} />
      <section className="mx-auto max-w-2xl">
        {inFlight && (
          <p
            role="status"
            aria-live="polite"
            className="mb-4 rounded-lg border-2 border-amber-950 bg-amber-100 px-4 py-3 text-center font-black text-amber-950"
          >
            {levelOneCopy.updatingGame}
          </p>
        )}
        <div className="mb-3 flex items-center justify-between rounded-lg border-2 px-3 py-2 sm:mb-4 sm:px-4 sm:py-3">
          <span className="font-bold">{levelOneCopy.teamScore}</span>
          <strong className="text-xl">{localTeam?.score ?? 0}</strong>
        </div>

        {activeLyric ? (
          <div className="rounded-xl border-2 p-3 sm:p-6">
            {tier && (
              <div
                className={`mb-3 inline-flex rounded-lg border-2 px-3 py-1.5 text-sm font-black sm:mb-4 sm:py-2 ${tier.swatchClassName}`}
              >
                {tier.label}
              </div>
            )}
            <p className="text-sm font-bold">{activeLyric.title}</p>
            <h2
              ref={lyricPromptRef}
              tabIndex={-1}
              className="mt-2 text-2xl leading-snug font-black outline-none sm:mt-3 sm:text-3xl"
            >
              {activeLyric.prompt}
            </h2>
            <form
              className="mt-5 space-y-3 sm:mt-6 sm:space-y-4"
              onSubmit={submitAnswer}
            >
              <div>
                <label
                  htmlFor="level-one-answer"
                  className="mb-1 block font-bold"
                >
                  {levelOneCopy.answerLabel}
                </label>
                <Input
                  ref={answerInputRef}
                  id="level-one-answer"
                  value={answer}
                  onChange={(event) => {
                    if (event.target.value !== answer) {
                      gameSoundEvents.typing(gameId)
                    }
                    setAnswer(event.target.value)
                  }}
                  placeholder={levelOneCopy.answerPlaceholder}
                  disabled={inFlight}
                  autoComplete="off"
                  enterKeyHint="done"
                  className="min-h-14 border-2 border-foreground bg-background text-lg font-bold text-foreground placeholder:text-zinc-600 focus-visible:border-foreground focus-visible:ring-foreground/60 sm:text-xl dark:placeholder:text-zinc-300"
                  aria-invalid={Boolean(answerError)}
                  aria-describedby={
                    answerError || mutationError
                      ? "level-one-answer-error"
                      : undefined
                  }
                />
              </div>
              {(answerError || mutationError) && (
                <p
                  id="level-one-answer-error"
                  role="alert"
                  className="font-semibold text-red-900 dark:text-red-100"
                >
                  {answerError ?? mutationError}
                </p>
              )}
              <div className="grid grid-cols-2 gap-2 sm:flex sm:gap-3">
                <Button
                  type="submit"
                  className="min-h-12 min-w-0 flex-1 px-2 text-base font-black"
                  disabled={inFlight}
                >
                  {inFlight ? levelOneCopy.answering : levelOneCopy.answer}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-12 min-w-0 flex-1 px-2 text-base font-black"
                  disabled={inFlight}
                  onClick={() => passState.setPassOpen(true)}
                >
                  {levelOneCopy.pass}
                </Button>
              </div>
            </form>
          </div>
        ) : (
          <div className="rounded-xl border-2 p-6 text-center">
            <p className="text-lg font-bold">
              {feedback ?? levelOneCopy.noActiveLyric}
            </p>
            {mutationError && (
              <p
                role="alert"
                className="mt-4 font-semibold text-red-900 dark:text-red-100"
              >
                {mutationError}
              </p>
            )}
            <Button
              className="mt-5 min-h-12 w-full text-base font-black sm:w-auto"
              disabled={inFlight}
              onClick={() => void onDraw()}
            >
              {inFlight ? levelOneCopy.drawing : levelOneCopy.drawNext}
            </Button>
          </div>
        )}
      </section>

      {passState.passOpen && (
        <GameConfirmationDialog
          title={levelOneCopy.passConfirmTitle}
          confirmLabel={
            inFlight ? levelOneCopy.passing : levelOneCopy.passConfirmAction
          }
          cancelLabel={levelOneCopy.passCancel}
          confirmVariant="destructive"
          inFlight={inFlight}
          error={mutationError}
          onClose={() => passState.setPassOpen(false)}
          onConfirm={() => void passState.confirmPass()}
        >
          <p>
            {levelOne?.passedAnyByTeamId[identity.teamId ?? ""]
              ? levelOneCopy.passConfirmBodyAfterPass
              : levelOneCopy.passConfirmBody}
          </p>
        </GameConfirmationDialog>
      )}
    </GameScreenShell>
  )
}
