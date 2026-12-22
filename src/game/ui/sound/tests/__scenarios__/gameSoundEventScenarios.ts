import type { GameSoundEvent } from "@/game/ui/sound/gameSoundEventChannel"

export const GAME_SOUND_TEST_FIXTURES = {
  gameId: "a1b2c3d4e5f6g7h8i9j0k1l2",
  secondsRemaining: 10,
} as const

export interface GameSoundEventScenario {
  label: string
  methodName: string
  args: readonly unknown[]
  expected: GameSoundEvent
}

export const GAME_SOUND_EVENT_SCENARIOS: readonly GameSoundEventScenario[] = [
  {
    label: "ready selected",
    methodName: "readySelected",
    args: [GAME_SOUND_TEST_FIXTURES.gameId],
    expected: {
      type: "ready-selected",
      gameId: GAME_SOUND_TEST_FIXTURES.gameId,
    },
  },
  {
    label: "ready deselected",
    methodName: "readyDeselected",
    args: [GAME_SOUND_TEST_FIXTURES.gameId],
    expected: {
      type: "ready-deselected",
      gameId: GAME_SOUND_TEST_FIXTURES.gameId,
    },
  },
  {
    label: "typing",
    methodName: "typing",
    args: [GAME_SOUND_TEST_FIXTURES.gameId],
    expected: { type: "typing", gameId: GAME_SOUND_TEST_FIXTURES.gameId },
  },
  {
    label: "button click",
    methodName: "buttonClick",
    args: [GAME_SOUND_TEST_FIXTURES.gameId],
    expected: {
      type: "button-click",
      gameId: GAME_SOUND_TEST_FIXTURES.gameId,
    },
  },
  {
    label: "bonus",
    methodName: "bonus",
    args: [GAME_SOUND_TEST_FIXTURES.gameId],
    expected: { type: "bonus", gameId: GAME_SOUND_TEST_FIXTURES.gameId },
  },
  {
    label: "countdown tick",
    methodName: "countdownTick",
    args: [
      GAME_SOUND_TEST_FIXTURES.gameId,
      GAME_SOUND_TEST_FIXTURES.secondsRemaining,
    ],
    expected: {
      type: "countdown-tick",
      gameId: GAME_SOUND_TEST_FIXTURES.gameId,
      secondsRemaining: GAME_SOUND_TEST_FIXTURES.secondsRemaining,
    },
  },
  {
    label: "error",
    methodName: "error",
    args: [GAME_SOUND_TEST_FIXTURES.gameId],
    expected: { type: "error", gameId: GAME_SOUND_TEST_FIXTURES.gameId },
  },
  {
    label: "failure",
    methodName: "failure",
    args: [GAME_SOUND_TEST_FIXTURES.gameId],
    expected: { type: "failure", gameId: GAME_SOUND_TEST_FIXTURES.gameId },
  },
  {
    label: "message received",
    methodName: "messageReceived",
    args: [GAME_SOUND_TEST_FIXTURES.gameId],
    expected: {
      type: "message-received",
      gameId: GAME_SOUND_TEST_FIXTURES.gameId,
    },
  },
  {
    label: "passed",
    methodName: "passed",
    args: [GAME_SOUND_TEST_FIXTURES.gameId],
    expected: { type: "passed", gameId: GAME_SOUND_TEST_FIXTURES.gameId },
  },
  {
    label: "round ended",
    methodName: "roundEnded",
    args: [GAME_SOUND_TEST_FIXTURES.gameId],
    expected: { type: "round-ended", gameId: GAME_SOUND_TEST_FIXTURES.gameId },
  },
  {
    label: "round started",
    methodName: "roundStarted",
    args: [GAME_SOUND_TEST_FIXTURES.gameId],
    expected: {
      type: "round-started",
      gameId: GAME_SOUND_TEST_FIXTURES.gameId,
    },
  },
  {
    label: "success",
    methodName: "success",
    args: [GAME_SOUND_TEST_FIXTURES.gameId],
    expected: { type: "success", gameId: GAME_SOUND_TEST_FIXTURES.gameId },
  },
  {
    label: "Level Two role selected",
    methodName: "levelTwoRoleSelected",
    args: [GAME_SOUND_TEST_FIXTURES.gameId],
    expected: {
      type: "level-two-role-selected",
      gameId: GAME_SOUND_TEST_FIXTURES.gameId,
    },
  },
  {
    label: "Level Two role deselected",
    methodName: "levelTwoRoleDeselected",
    args: [GAME_SOUND_TEST_FIXTURES.gameId],
    expected: {
      type: "level-two-role-deselected",
      gameId: GAME_SOUND_TEST_FIXTURES.gameId,
    },
  },
  {
    label: "Level Two tree planting",
    methodName: "levelTwoTreePlanting",
    args: [GAME_SOUND_TEST_FIXTURES.gameId],
    expected: {
      type: "level-two-tree-planting",
      gameId: GAME_SOUND_TEST_FIXTURES.gameId,
    },
  },
  {
    label: "Level Two tree planted",
    methodName: "levelTwoTreePlanted",
    args: [GAME_SOUND_TEST_FIXTURES.gameId],
    expected: {
      type: "level-two-tree-planted",
      gameId: GAME_SOUND_TEST_FIXTURES.gameId,
    },
  },
  {
    label: "Level Two tree moved",
    methodName: "levelTwoTreeMoved",
    args: [GAME_SOUND_TEST_FIXTURES.gameId],
    expected: {
      type: "level-two-tree-moved",
      gameId: GAME_SOUND_TEST_FIXTURES.gameId,
    },
  },
  {
    label: "Level Two ornament dropped",
    methodName: "levelTwoOrnamentDropped",
    args: [GAME_SOUND_TEST_FIXTURES.gameId],
    expected: {
      type: "level-two-ornament-dropped",
      gameId: GAME_SOUND_TEST_FIXTURES.gameId,
    },
  },
  {
    label: "Level Two ornament landed",
    methodName: "levelTwoOrnamentLanded",
    args: [GAME_SOUND_TEST_FIXTURES.gameId],
    expected: {
      type: "level-two-ornament-landed",
      gameId: GAME_SOUND_TEST_FIXTURES.gameId,
    },
  },
  {
    label: "Level Two ornament missed",
    methodName: "levelTwoOrnamentMissed",
    args: [GAME_SOUND_TEST_FIXTURES.gameId],
    expected: {
      type: "level-two-ornament-missed",
      gameId: GAME_SOUND_TEST_FIXTURES.gameId,
    },
  },
  {
    label: "Level Two dog chasing",
    methodName: "levelTwoDogChasing",
    args: [GAME_SOUND_TEST_FIXTURES.gameId],
    expected: {
      type: "level-two-dog-chasing",
      gameId: GAME_SOUND_TEST_FIXTURES.gameId,
    },
  },
  {
    label: "Level Two dog tackled",
    methodName: "levelTwoDogTackled",
    args: [GAME_SOUND_TEST_FIXTURES.gameId],
    expected: {
      type: "level-two-dog-tackled",
      gameId: GAME_SOUND_TEST_FIXTURES.gameId,
    },
  },
  {
    label: "Level Two dog retreating",
    methodName: "levelTwoDogRetreating",
    args: [GAME_SOUND_TEST_FIXTURES.gameId],
    expected: {
      type: "level-two-dog-retreating",
      gameId: GAME_SOUND_TEST_FIXTURES.gameId,
    },
  },
  {
    label: "Level Two dog hidden",
    methodName: "levelTwoDogHidden",
    args: [GAME_SOUND_TEST_FIXTURES.gameId],
    expected: {
      type: "level-two-dog-hidden",
      gameId: GAME_SOUND_TEST_FIXTURES.gameId,
    },
  },
  {
    label: "final scores revealed",
    methodName: "finalScoresRevealed",
    args: [GAME_SOUND_TEST_FIXTURES.gameId],
    expected: {
      type: "final-scores-revealed",
      gameId: GAME_SOUND_TEST_FIXTURES.gameId,
    },
  },
  {
    label: "Level Two tackle lock ended",
    methodName: "levelTwoTackleLockEnded",
    args: [GAME_SOUND_TEST_FIXTURES.gameId],
    expected: {
      type: "level-two-tackle-lock-ended",
      gameId: GAME_SOUND_TEST_FIXTURES.gameId,
    },
  },
]
