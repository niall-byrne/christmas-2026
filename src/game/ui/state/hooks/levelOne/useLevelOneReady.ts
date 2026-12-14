"use client"

import type { LevelOneReadyResponse } from "@/contracts/game/api/data/levelOne"

export function useLevelOneReady(
  ready: boolean | null,
  onReady: () => Promise<LevelOneReadyResponse | null>,
  onWait: () => Promise<LevelOneReadyResponse | null>
) {
  async function setReadyForRound() {
    await onReady()
  }

  async function waitForRound() {
    await onWait()
  }

  return { ready, setReadyForRound, waitForRound }
}
