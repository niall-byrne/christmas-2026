"use client"

import type { GameMessageSentEvent } from "@/schemas/game/redis/gameStateEvent"
import { gameSoundEvents } from "@/game/ui/sound/gameSoundEventGenerator"
import type { GameSystemMessage } from "@/game/ui/state/systemMessageGenerator"

export type GameMessage = GameMessageSentEvent["data"] | GameSystemMessage

type Listener = () => void

export const EMPTY_GAME_MESSAGES: GameMessage[] = []
const MAX_VISIBLE_MESSAGES = 3
const MAX_REMEMBERED_IDS = 256

class GameMessageState {
  protected readonly messages = new Map<string, GameMessage[]>()
  protected readonly listeners = new Map<string, Set<Listener>>()
  protected readonly seenIds = new Map<string, Set<string>>()
  protected readonly seenIdOrder = new Map<string, string[]>()

  getSnapshot(gameId: string): GameMessage[] {
    return this.messages.get(gameId) ?? EMPTY_GAME_MESSAGES
  }

  addMessage(gameId: string, message: GameMessage): boolean {
    if (!this.rememberMessageId(gameId, message.id)) return false
    this.appendVisibleMessage(gameId, message)
    gameSoundEvents.messageReceived(gameId)
    this.notify(gameId)
    return true
  }

  addSystemMessage(message: GameSystemMessage): boolean {
    return this.addMessage(message.gameId, message)
  }

  dismiss(gameId: string, messageId: string): void {
    const current = this.getSnapshot(gameId)
    const next = current.filter(({ id }) => id !== messageId)
    if (next.length === current.length) return

    this.messages.set(gameId, next)
    this.notify(gameId)
  }

  clear(gameId: string): void {
    const hadMessages = this.messages.delete(gameId)
    const hadSeenIds = this.seenIds.delete(gameId)
    this.seenIdOrder.delete(gameId)
    if (hadMessages || hadSeenIds) this.notify(gameId)
  }

  subscribe(gameId: string, listener: Listener): () => void {
    const gameListeners = this.listeners.get(gameId) ?? new Set<Listener>()
    gameListeners.add(listener)
    this.listeners.set(gameId, gameListeners)

    return () => {
      gameListeners.delete(listener)
      if (gameListeners.size === 0) this.listeners.delete(gameId)
    }
  }

  protected rememberMessageId(gameId: string, messageId: string): boolean {
    const seen = this.seenIds.get(gameId) ?? new Set<string>()
    if (seen.has(messageId)) return false

    const order = this.seenIdOrder.get(gameId) ?? []
    seen.add(messageId)
    order.push(messageId)
    if (order.length > MAX_REMEMBERED_IDS) {
      const expiredId = order.shift()
      if (expiredId) seen.delete(expiredId)
    }
    this.seenIds.set(gameId, seen)
    this.seenIdOrder.set(gameId, order)
    return true
  }

  protected appendVisibleMessage(gameId: string, message: GameMessage): void {
    this.messages.set(
      gameId,
      [...this.getSnapshot(gameId), message].slice(-MAX_VISIBLE_MESSAGES)
    )
  }

  protected notify(gameId: string): void {
    for (const listener of this.listeners.get(gameId) ?? []) {
      listener()
    }
  }
}

export const gameMessageState = new GameMessageState()
