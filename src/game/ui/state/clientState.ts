"use client"

import type { GameReadResponse } from "@/contracts/game/api/data/game"
import { GameReadResponseSchema } from "@/schemas/game/api/data/game"
import { gameMessageState } from "@/game/ui/state/gameMessageState"
import { generateGameSystemMessage } from "@/game/ui/state/systemMessageGenerator"

type Listener = () => void

class GameClientState {
  private readonly gameStates = new Map<string, GameReadResponse>()
  private readonly listeners = new Map<string, Set<Listener>>()

  getSnapshot(gameId: string): GameReadResponse | null {
    return this.gameStates.get(gameId) ?? null
  }

  applySnapshot(snapshot: unknown): boolean {
    const parsed = GameReadResponseSchema.safeParse(snapshot)
    if (!parsed.success) {
      return false
    }

    const current = this.gameStates.get(parsed.data.gameId)
    if (current && parsed.data.revision <= current.revision) {
      return false
    }

    this.gameStates.set(parsed.data.gameId, parsed.data)
    if (current) {
      const systemMessage = generateGameSystemMessage(current, parsed.data)
      if (systemMessage) gameMessageState.addSystemMessage(systemMessage)
    }
    this.notify(parsed.data.gameId)
    return true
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
