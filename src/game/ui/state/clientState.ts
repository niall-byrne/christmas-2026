"use client"

import type { GameReadResponse } from "@/contracts/game/api/data/game"
import { GameReadResponseSchema } from "@/schemas/game/api/data/game"
import { gameMessageState } from "@/game/ui/state/gameMessageState"
import { generateGameSystemMessage } from "@/game/ui/state/systemMessageGenerator"
import { gameSoundEvents } from "@/game/ui/sound/gameSoundEventGenerator"

type Listener = () => void

type GameSnapshotApplyResult = "applied" | "stale" | "invalid"

class GameClientState {
  private readonly gameStates = new Map<string, GameReadResponse>()
  private readonly listeners = new Map<string, Set<Listener>>()

  getSnapshot(gameId: string): GameReadResponse | null {
    return this.gameStates.get(gameId) ?? null
  }

  applySnapshot(snapshot: unknown): GameSnapshotApplyResult {
    const parsed = GameReadResponseSchema.safeParse(snapshot)
    if (!parsed.success) {
      return "invalid"
    }

    const gameId = parsed.data.game.gameId
    const revision = parsed.data.game.revision
    const current = this.gameStates.get(gameId)
    if (current && revision <= current.game.revision) {
      return "stale"
    }

    this.gameStates.set(gameId, parsed.data)
    if (current) {
      const systemMessage = generateGameSystemMessage(current, parsed.data)
      if (systemMessage) gameMessageState.addSystemMessage(systemMessage)

      const previousLevelOne = current.levels[1]
      const nextLevelOne = parsed.data.levels[1]
      if (
        previousLevelOne?.roundStatus === "level_instructions" &&
        nextLevelOne?.roundStatus === "level_in_progress"
      ) {
        gameSoundEvents.roundStarted(gameId)
      }
      if (
        previousLevelOne?.roundStatus === "level_in_progress" &&
        nextLevelOne?.roundStatus === "level_complete"
      ) {
        gameSoundEvents.roundEnded(gameId)
      }

      if (previousLevelOne && nextLevelOne) {
        for (const [teamId, passedLyrics] of Object.entries(
          nextLevelOne.passedLyricsByTeamId
        )) {
          const previousPassed =
            previousLevelOne.passedLyricsByTeamId[teamId] ?? []
          if (passedLyrics.length > previousPassed.length) {
            gameSoundEvents.passed(gameId)
            break
          }
        }
        for (const [teamId, awarded] of Object.entries(
          nextLevelOne.completionBonusAwardedByTeamId
        )) {
          if (
            awarded &&
            previousLevelOne.completionBonusAwardedByTeamId[teamId] !== true
          ) {
            gameSoundEvents.bonus(gameId)
            break
          }
        }
      }
    }
    this.notify(gameId)
    return "applied"
  }

  clearSnapshot(gameId: string): void {
    if (!this.gameStates.delete(gameId)) {
      return
    }

    this.notify(gameId)
  }

  subscribe(gameId: string, listener: Listener): () => void {
    const gameListeners = this.listeners.get(gameId) ?? new Set<Listener>()
    gameListeners.add(listener)
    this.listeners.set(gameId, gameListeners)

    return () => {
      gameListeners.delete(listener)
      if (gameListeners.size === 0) {
        this.listeners.delete(gameId)
      }
    }
  }

  private notify(gameId: string): void {
    for (const listener of this.listeners.get(gameId) ?? []) {
      listener()
    }
  }
}

export const gameClientState = new GameClientState()
