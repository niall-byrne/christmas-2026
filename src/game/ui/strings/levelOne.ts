export const LEVEL_ONE_URGENT_SECONDS = 30
export const LEVEL_ONE_FEEDBACK_DURATION_MS = 750

export const levelOneCopy = {
  title: "Level 1",
  instructionsTitle: "",
  instructionsLabel: "Level 1 instructions",
  instructionsIntro:
    "Your uncle Niall is getting on in years and can’t remember the words to his favourite Christmas carols any more. Team up to fill in the missing lyrics and help him finish every festive singalong.",
  instructionsDraw:
    "Your first lyric appears when the 2-minute round starts. Type the missing words, then choose Draw next lyric after you solve or pass each one.",
  instructionsScoring:
    "Answer quickly to earn more points for your team: 150, 125, 105, 100, 95, 90, or 75 points per lyric. The points drop as time passes.",
  instructionsPassing:
    "If you are stuck, Pass sends the lyric to your teammate. Your team can earn a +500 bonus by completing the round without passing once, but any pass gives up that bonus.",
  instructionsTeamwork:
    "You and your teammate each receive lyrics independently. A passed lyric joins your teammate’s queue unless they are already working on that lyric.",
  ready: "Ready",
  waiting: "I'm not ready!",
  drawNext: "Draw next lyric",
  answer: "Answer",
  pass: "Pass",
  answering: "Checking…",
  drawing: "Drawing…",
  passing: "Passing…",
  advancing: "Advancing…",
  loadingReadiness: "Loading readiness…",
  waitingForPlayers: "Waiting for other players...",
  countdownPrefix: "Game starts in",
  countdownSeconds: "seconds",
  countdownAnnouncement: (seconds: number) =>
    `Game starts in ${seconds} seconds.`,
  answerLabel: "Your answer",
  answerPlaceholder: "Type the missing lyric",
  answerRequired: "Enter an answer.",
  incorrect: "Not quite. Try again.",
  correct: "Correct!",
  unexpectedErrorTitle: "Game update",
  roundComplete: "Round complete",
  noActiveLyric: "No lyric is active. A new lyric will appear when ready.",
  passConfirmTitle: "Pass this lyric?",
  passConfirmBody:
    "Passing sends this lyric to your teammate. It also forfeits the team's +500 zero-pass completion bonus for this round.",
  passConfirmBodyAfterPass: "Passing sends this lyric to your teammate.",
  passConfirmAction: "Pass lyric",
  passCancel: "Keep lyric",
  updatingGame: "Updating game…",
  playerStatsLabel: "Player lyric stats",
  playerStats: (name: string, count: number) => `${name}: ${count}`,
  localIdentity: "You",
  teamScore: "Team score",
  solvedCount: (count: number) => `${count} solved`,
  teammateActive: "Active lyric",
  teammateQueued: "Lyric queued",
  teammateWaiting: "No active lyric",
  teammatesTitle: "Teammate progress",
  bonusAwarded: "Completion bonus: +500 awarded",
  bonusNotAwarded: "Completion bonus: not awarded",
  passedStatus: "Team passed at least once",
  noPassStatus: "Team passed no lyrics",
  recapTitle: "Level 1 recap",
  recapDone: "Done",
  recapPlayersTitle: "Solved lyrics",
  localIdentityLabel: (identity: string) => ` (${identity})`,
  countdown: (seconds: number) => `${seconds}s`,
  countdownUrgent: (seconds: number) => `${seconds}s`,
  countdownComplete: "Round complete",
  unexpectedError: "Something went wrong. Please try again.",
  requestFailed: (status: number) => `Request failed (${status}).`,
  award: (points: number) => `Correct — ${points} points awarded!`,
  tierLabel: (points: number) => `${points} pts`,
} as const

export type LevelOneTier = {
  points: 150 | 125 | 105 | 100 | 95 | 90 | 75
  label: string
  swatchClassName: string
}

export function levelOneSpeedTier(elapsedSeconds: number): LevelOneTier {
  const elapsed = Math.max(0, elapsedSeconds)
  if (elapsed < 5)
    return {
      points: 150,
      label: "Gold — 150 points",
      swatchClassName: "border-yellow-900 bg-yellow-300 text-yellow-950",
    }
  if (elapsed < 10)
    return {
      points: 125,
      label: "Teal — 125 points",
      swatchClassName: "border-teal-950 bg-teal-200 text-teal-950",
    }
  if (elapsed < 15)
    return {
      points: 105,
      label: "Lime — 105 points",
      swatchClassName: "border-lime-950 bg-lime-200 text-lime-950",
    }
  if (elapsed < 20)
    return {
      points: 100,
      label: "Slate — 100 points",
      swatchClassName: "border-slate-950 bg-slate-200 text-slate-950",
    }
  if (elapsed < 25)
    return {
      points: 95,
      label: "Amber — 95 points",
      swatchClassName: "border-amber-950 bg-amber-200 text-amber-950",
    }
  if (elapsed < 30)
    return {
      points: 90,
      label: "Orange — 90 points",
      swatchClassName: "border-orange-950 bg-orange-200 text-orange-950",
    }
  return {
    points: 75,
    label: "Coral — 75 points",
    swatchClassName: "border-red-950 bg-red-200 text-red-950",
  }
}
