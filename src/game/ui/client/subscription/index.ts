"use client"

import {
  SSE_HEARTBEAT_EVENT,
  SSE_HEARTBEAT_TIMEOUT_MS,
} from "@/contracts/realtime/sse"
import { gameClientState } from "@/game/ui/state/clientState"
import { gameClientLogger } from "@/game/ui/client/logger"
import { FallbackPolling } from "@/game/ui/client/subscription/fallbackPolling"
import { GameSnapshot } from "@/game/ui/client/subscription/gameSnapshot"
import { GameStateEvents } from "@/game/ui/client/subscription/gameStateEvents"
import { gameMessageState } from "@/game/ui/state/gameMessageState"
import { DeadlinePolling } from "@/game/ui/client/subscription/deadlinePolling"

class GameStateSubscription {
  protected active = true
  protected readonly eventSource: EventSource
  protected readonly fallbackPolling: FallbackPolling
  protected readonly gameSnapshot: GameSnapshot
  protected readonly gameStateEvents: GameStateEvents
  protected readonly deadlinePolling: DeadlinePolling
  protected unsubscribeState: (() => void) | undefined
  protected streamLivenessTimer: ReturnType<typeof setTimeout> | undefined

  constructor(protected readonly gameId: string) {
    this.eventSource = new EventSource(
      `/api/v1/games/${encodeURIComponent(gameId)}/events`
    )
    this.fallbackPolling = new FallbackPolling({
      fetchSnapshot: () => this.gameSnapshot.fetch(),
      isActive: () => this.active,
    })
    this.gameSnapshot = new GameSnapshot(gameId, {
      isActive: () => this.active,
      applySnapshot: (snapshot) => gameClientState.applySnapshot(snapshot),
      onUnauthorized: () => this.handleTerminalSnapshotResponse(),
      onNotFound: () => {
        gameClientState.clearSnapshot(gameId)
        this.handleTerminalSnapshotResponse()
      },
    })
    this.deadlinePolling = new DeadlinePolling({
      gameId,
      fetchSnapshot: () => this.gameSnapshot.fetch(),
    })
    this.gameStateEvents = new GameStateEvents(
      gameId,
      (snapshot) => gameClientState.applySnapshot(snapshot),
      gameClientLogger,
      (message) => gameMessageState.addMessage(gameId, message)
    )
  }

  subscribe(): () => void {
    this.unsubscribeState = gameClientState.subscribe(this.gameId, () => {
      this.deadlinePolling.update(gameClientState.getSnapshot(this.gameId))
    })
    this.deadlinePolling.update(gameClientState.getSnapshot(this.gameId))
    this.eventSource.onopen = () => this.handleEventSourceOpen()
    this.eventSource.onmessage = (event) => {
      this.resetStreamLivenessTimer()
      this.gameStateEvents.handle(event)
    }
    this.eventSource.onerror = () => {
      gameClientLogger.warn("SSE connection errored", {
        component: "GameStateSubscription",
        gameId: this.gameId,
        readyState: this.eventSource.readyState,
      })
      this.fallbackPolling.start()
    }
    this.eventSource.addEventListener(SSE_HEARTBEAT_EVENT, this.handleHeartbeat)

    return () => this.cleanup()
  }

  protected handleEventSourceOpen() {
    this.fallbackPolling.stop()
    this.resetStreamLivenessTimer()
    gameClientLogger.info("SSE connection opened", {
      component: "GameStateSubscription",
      gameId: this.gameId,
    })
    void this.gameSnapshot.fetch()
  }

  protected handleHeartbeat = () => {
    this.resetStreamLivenessTimer()
    gameClientLogger.info("Received SSE heartbeat", {
      component: "GameStateSubscription",
      gameId: this.gameId,
    })
  }

  protected resetStreamLivenessTimer() {
    this.stopStreamLivenessTimer()
    this.streamLivenessTimer = setTimeout(() => {
      this.streamLivenessTimer = undefined
      gameClientLogger.warn(
        "SSE heartbeat timed out; starting snapshot polling",
        {
          component: "GameStateSubscription",
          gameId: this.gameId,
          timeoutMs: SSE_HEARTBEAT_TIMEOUT_MS,
        }
      )
      this.fallbackPolling.startImmediately()
    }, SSE_HEARTBEAT_TIMEOUT_MS)
  }

  protected stopStreamLivenessTimer() {
    if (this.streamLivenessTimer === undefined) return
    clearTimeout(this.streamLivenessTimer)
    this.streamLivenessTimer = undefined
  }

  protected handleTerminalSnapshotResponse() {
    this.active = false
    this.deadlinePolling.stop()
    this.unsubscribeState?.()
    this.unsubscribeState = undefined
    this.fallbackPolling.stop()
    this.stopStreamLivenessTimer()
    this.eventSource.close()
    gameMessageState.clear(this.gameId)
  }

  protected cleanup() {
    this.active = false
    this.deadlinePolling.stop()
    this.unsubscribeState?.()
    this.unsubscribeState = undefined
    this.fallbackPolling.stop()
    this.stopStreamLivenessTimer()
    this.eventSource.removeEventListener(
      SSE_HEARTBEAT_EVENT,
      this.handleHeartbeat
    )
    this.eventSource.close()
  }
}

type SharedSubscription = {
  referenceCount: number
  cleanup: () => void
}

const sharedSubscriptions = new Map<string, SharedSubscription>()

export function subscribeToGameState(gameId: string): () => void {
  let sharedSubscription = sharedSubscriptions.get(gameId)
  if (!sharedSubscription) {
    sharedSubscription = {
      referenceCount: 0,
      cleanup: new GameStateSubscription(gameId).subscribe(),
    }
    sharedSubscriptions.set(gameId, sharedSubscription)
  }
  sharedSubscription.referenceCount += 1

  let active = true
  return () => {
    if (!active) return
    active = false
    const currentSubscription = sharedSubscriptions.get(gameId)
    if (currentSubscription !== sharedSubscription) return
    currentSubscription.referenceCount -= 1
    if (currentSubscription.referenceCount > 0) return

    sharedSubscriptions.delete(gameId)
    currentSubscription.cleanup()
    gameMessageState.clear(gameId)
  }
}
