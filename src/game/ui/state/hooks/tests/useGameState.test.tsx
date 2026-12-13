import { act, cleanup, renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
  GAME_LOBBY_LEVEL,
  type GameReadResponse,
} from "@/contracts/game/api/data/game"
import {
  SSE_HEARTBEAT_EVENT,
  SSE_HEARTBEAT_INTERVAL_MS,
  SSE_HEARTBEAT_TIMEOUT_MS,
} from "@/contracts/realtime/sse"
import { GameEventType } from "@/contracts/game/api/data"
import { gameClientState } from "@/game/ui/state/clientState"
import { useGameState } from "@/game/ui/state/hooks/useGameState"

class MockEventSource {
  static instances: MockEventSource[] = []
  onopen: ((this: EventSource, event: Event) => void) | null = null
  onmessage: ((this: EventSource, event: MessageEvent) => void) | null = null
  onerror: ((this: EventSource, event: Event) => void) | null = null
  closed = false
  protected readonly eventListeners = new Map<string, Set<EventListener>>()

  constructor(public readonly url: string | URL) {
    MockEventSource.instances.push(this)
  }

  close = vi.fn(() => {
    this.closed = true
  })

  emitOpen() {
    this.onopen?.call(this as unknown as EventSource, new Event("open"))
  }

  emitError() {
    this.onerror?.call(this as unknown as EventSource, new Event("error"))
  }

  emitMessage(data: string) {
    this.onmessage?.call(
      this as unknown as EventSource,
      { data } as MessageEvent
    )
  }

  addEventListener(type: string, listener: EventListener) {
    const listeners = this.eventListeners.get(type) ?? new Set<EventListener>()
    listeners.add(listener)
    this.eventListeners.set(type, listeners)
  }

  removeEventListener(type: string, listener: EventListener) {
    this.eventListeners.get(type)?.delete(listener)
  }

  emitEvent(type: string): number {
    const listeners = this.eventListeners.get(type)
    for (const listener of listeners ?? []) {
      listener(new Event(type))
    }
    return listeners?.size ?? 0
  }
}

describe("useGameState", () => {
  const TEST_FIXTURES = {
    gameId: "a1b2c3d4e5f6g7h8i9j0k1l2",
    createdAt: "2026-11-14T00:00:00.000Z",
  } as const

  function snapshot(
    revision: number,
    name = `Game ${revision}`
  ): GameReadResponse {
    return {
      game: {
        gameId: TEST_FIXTURES.gameId,
        name,
        currentLevel: GAME_LOBBY_LEVEL,
        revision,
        createdAt: TEST_FIXTURES.createdAt,
        recipients: [],
      },
      teams: [],
      players: [],
      lobby: { readinessByPlayerId: {} },
      levels: {},
    }
  }

  function levelOneSnapshot(
    revision: number,
    roundStatus: "level_in_progress" | "level_complete" = "level_in_progress"
  ): GameReadResponse {
    const state = snapshot(revision)
    state.game.currentLevel = 1
    state.levels[1] = {
      roundStatus,
      roundStartedAt: "2026-12-12T11:58:05.000Z",
      roundEndsAt: "2026-12-12T12:00:05.000Z",
      players: {},
      readinessByPlayerId: {},
      passedLyricsByTeamId: {},
      passedAnyByTeamId: {},
      completedAt:
        roundStatus === "level_complete" ? "2026-12-12T12:00:05.000Z" : null,
      completionBonusAwardedByTeamId: {},
    }
    return state
  }

  beforeEach(() => {
    MockEventSource.instances = []
    vi.stubGlobal(
      "EventSource",
      MockEventSource as unknown as typeof EventSource
    )
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json(snapshot(1)))
    )
    gameClientState.clearSnapshot(TEST_FIXTURES.gameId)
  })

  describe("when subscription is disabled", () => {
    it("does not open the event stream until enabled", () => {
      const hook = renderHook(
        ({ enabled }: { enabled: boolean }) =>
          useGameState(TEST_FIXTURES.gameId, enabled),
        { initialProps: { enabled: false } }
      )

      expect(MockEventSource.instances).toHaveLength(0)

      hook.rerender({ enabled: true })

      expect(MockEventSource.instances).toHaveLength(1)
    })
  })

  afterEach(() => {
    cleanup()
    gameClientState.clearSnapshot(TEST_FIXTURES.gameId)
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  describe("when the event stream opens", () => {
    let source: MockEventSource
    let getHookState: () => GameReadResponse | null

    beforeEach(() => {
      const hook = renderHook(() => useGameState(TEST_FIXTURES.gameId))
      getHookState = () => hook.result.current
      source = MockEventSource.instances[0]
    })

    it("fetches a snapshot only after the EventSource is open", async () => {
      expect(fetch).not.toHaveBeenCalled()
      act(() => source.emitOpen())
      await vi.waitFor(() => {
        expect(getHookState()).toEqual(snapshot(1))
      })
    })
  })

  describe("when a round starts on the event stream", () => {
    let source: MockEventSource
    let unmount: () => void

    beforeEach(() => {
      vi.useFakeTimers()
      vi.setSystemTime(new Date("2026-12-12T12:00:00.000Z"))
      const hook = renderHook(() => useGameState(TEST_FIXTURES.gameId))
      unmount = hook.unmount
      source = MockEventSource.instances[0]
      act(() => {
        source.emitMessage(
          JSON.stringify({
            type: GameEventType.STATE_CHANGED,
            data: levelOneSnapshot(1),
          })
        )
      })
    })

    it("reads the snapshot at the deadline and applies the completed round", async () => {
      vi.mocked(fetch).mockResolvedValue(
        Response.json(levelOneSnapshot(2, "level_complete"))
      )
      await act(async () => {
        await vi.advanceTimersByTimeAsync(4_999)
      })
      expect(fetch).not.toHaveBeenCalled()
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1)
      })
      expect(fetch).toHaveBeenCalledWith(
        `/api/v1/games/${TEST_FIXTURES.gameId}`,
        { cache: "no-store" }
      )
      expect(gameClientState.getSnapshot(TEST_FIXTURES.gameId)).toEqual(
        levelOneSnapshot(2, "level_complete")
      )
      await act(async () => {
        await vi.advanceTimersByTimeAsync(20_000)
      })
      expect(fetch).toHaveBeenCalledOnce()
    })

    it("retries after a failed snapshot request until completion", async () => {
      vi.mocked(fetch)
        .mockResolvedValueOnce(new Response(null, { status: 503 }))
        .mockResolvedValueOnce(
          Response.json(levelOneSnapshot(2, "level_complete"))
        )
      await act(async () => {
        await vi.advanceTimersByTimeAsync(5_000)
      })
      expect(gameClientState.getSnapshot(TEST_FIXTURES.gameId)).toEqual(
        levelOneSnapshot(1)
      )
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1_000)
      })
      expect(gameClientState.getSnapshot(TEST_FIXTURES.gameId)).toEqual(
        levelOneSnapshot(2, "level_complete")
      )
      expect(fetch).toHaveBeenCalledTimes(2)
    })

    it("retries when the server still reports the round in progress", async () => {
      vi.mocked(fetch)
        .mockResolvedValueOnce(Response.json(levelOneSnapshot(1)))
        .mockResolvedValueOnce(
          Response.json(levelOneSnapshot(2, "level_complete"))
        )
      await act(async () => {
        await vi.advanceTimersByTimeAsync(5_000)
      })
      expect(gameClientState.getSnapshot(TEST_FIXTURES.gameId)).toEqual(
        levelOneSnapshot(1)
      )
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1_000)
      })
      expect(gameClientState.getSnapshot(TEST_FIXTURES.gameId)).toEqual(
        levelOneSnapshot(2, "level_complete")
      )
    })

    it("stops polling when a completion event arrives", async () => {
      act(() => {
        source.emitMessage(
          JSON.stringify({
            type: GameEventType.STATE_CHANGED,
            data: levelOneSnapshot(2, "level_complete"),
          })
        )
      })
      await act(async () => {
        await vi.advanceTimersByTimeAsync(5_000)
      })
      expect(fetch).not.toHaveBeenCalled()
    })

    it("stops polling when the subscription is removed", async () => {
      unmount()
      await act(async () => {
        await vi.advanceTimersByTimeAsync(5_000)
      })
      expect(fetch).not.toHaveBeenCalled()
    })

    it.each([{ status: 401 }, { status: 404 }])(
      "stops polling after a $status snapshot response",
      async ({ status }) => {
        vi.mocked(fetch).mockResolvedValue(new Response(null, { status }))
        await act(async () => {
          await vi.advanceTimersByTimeAsync(20_000)
        })
        expect(fetch).toHaveBeenCalledOnce()
        expect(source.closed).toBe(true)
      }
    )
  })

  describe("when the initial snapshot contains an active round", () => {
    beforeEach(async () => {
      vi.useFakeTimers()
      vi.setSystemTime(new Date("2026-12-12T12:00:00.000Z"))
      vi.mocked(fetch)
        .mockResolvedValueOnce(Response.json(levelOneSnapshot(1)))
        .mockResolvedValueOnce(
          Response.json(levelOneSnapshot(2, "level_complete"))
        )
      renderHook(() => useGameState(TEST_FIXTURES.gameId))
      act(() => MockEventSource.instances[0].emitOpen())
      await act(async () => {
        await vi.advanceTimersByTimeAsync(0)
      })
    })

    it("schedules the deadline read from the fetched snapshot", async () => {
      expect(gameClientState.getSnapshot(TEST_FIXTURES.gameId)).toEqual(
        levelOneSnapshot(1)
      )
      await act(async () => {
        await vi.advanceTimersByTimeAsync(5_000)
      })
      expect(fetch).toHaveBeenCalledTimes(2)
      expect(gameClientState.getSnapshot(TEST_FIXTURES.gameId)).toEqual(
        levelOneSnapshot(2, "level_complete")
      )
    })
  })

  describe("when the EventSource connection is interrupted", () => {
    describe("when an open stream stops sending heartbeats", () => {
      let source: MockEventSource

      beforeEach(async () => {
        vi.useFakeTimers()
        vi.mocked(fetch).mockResolvedValue(
          Response.json(snapshot(2, "Recovered by polling"))
        )
        renderHook(() => useGameState(TEST_FIXTURES.gameId))
        source = MockEventSource.instances[0]
        act(() => source.emitOpen())
        await act(async () => {
          await vi.advanceTimersByTimeAsync(0)
        })
      })

      it("starts fallback polling when the heartbeat timeout expires", async () => {
        await act(async () => {
          await vi.advanceTimersByTimeAsync(SSE_HEARTBEAT_TIMEOUT_MS)
        })

        expect(fetch).toHaveBeenCalledTimes(2)
        expect(gameClientState.getSnapshot(TEST_FIXTURES.gameId)).toEqual(
          snapshot(2, "Recovered by polling")
        )
      })

      it("resets the timeout when a heartbeat arrives", async () => {
        await act(async () => {
          await vi.advanceTimersByTimeAsync(SSE_HEARTBEAT_INTERVAL_MS)
        })
        act(() => {
          expect(source.emitEvent(SSE_HEARTBEAT_EVENT)).toBe(1)
        })
        await act(async () => {
          await vi.advanceTimersByTimeAsync(SSE_HEARTBEAT_TIMEOUT_MS - 1)
        })
        expect(fetch).toHaveBeenCalledOnce()

        await act(async () => {
          await vi.advanceTimersByTimeAsync(1)
        })
        expect(fetch).toHaveBeenCalledTimes(2)
      })
    })

    describe("when an open stream receives a game update", () => {
      let source: MockEventSource

      beforeEach(async () => {
        vi.useFakeTimers()
        renderHook(() => useGameState(TEST_FIXTURES.gameId))
        source = MockEventSource.instances[0]
        act(() => source.emitOpen())
        await act(async () => {
          await vi.advanceTimersByTimeAsync(0)
        })
      })

      it("resets the liveness timeout when a game update arrives", async () => {
        await act(async () => {
          await vi.advanceTimersByTimeAsync(SSE_HEARTBEAT_INTERVAL_MS)
        })
        act(() =>
          source.emitMessage(
            JSON.stringify({
              type: GameEventType.STATE_CHANGED,
              data: snapshot(2, "Updated by the stream"),
            })
          )
        )

        await act(async () => {
          await vi.advanceTimersByTimeAsync(SSE_HEARTBEAT_TIMEOUT_MS - 1)
        })
        expect(fetch).toHaveBeenCalledOnce()

        await act(async () => {
          await vi.advanceTimersByTimeAsync(1)
        })
        expect(fetch).toHaveBeenCalledTimes(2)
      })
    })

    describe("when the EventSource reconnects after an outage", () => {
      let source: MockEventSource

      beforeEach(async () => {
        vi.mocked(fetch)
          .mockResolvedValueOnce(Response.json(snapshot(2, "First connection")))
          .mockResolvedValueOnce(Response.json(snapshot(4, "Updated offline")))
        vi.useFakeTimers()
        renderHook(() => useGameState(TEST_FIXTURES.gameId))
        source = MockEventSource.instances[0]
        act(() => source.emitOpen())
        await vi.waitFor(() => {
          expect(gameClientState.getSnapshot(TEST_FIXTURES.gameId)).toEqual(
            snapshot(2, "First connection")
          )
        })
      })

      it("recovers state after disconnecting and reconnecting", async () => {
        act(() => source.emitError())
        await act(async () => {
          await vi.advanceTimersByTimeAsync(5_000)
        })
        expect(fetch).toHaveBeenCalledOnce()

        await act(async () => {
          source.emitOpen()
          await vi.advanceTimersByTimeAsync(0)
        })
        expect(gameClientState.getSnapshot(TEST_FIXTURES.gameId)).toEqual(
          snapshot(4, "Updated offline")
        )
        expect(fetch).toHaveBeenCalledTimes(2)
        expect(MockEventSource.instances).toHaveLength(1)
      })
    })

    describe("when EventSource errors repeat during the outage grace period", () => {
      let source: MockEventSource

      beforeEach(() => {
        vi.useFakeTimers()
        vi.mocked(fetch).mockResolvedValue(
          Response.json(snapshot(3, "Recovered by polling"))
        )
        renderHook(() => useGameState(TEST_FIXTURES.gameId))
        source = MockEventSource.instances[0]
      })

      it("starts fallback polling after the outage grace period", async () => {
        act(() => source.emitError())

        await act(async () => {
          await vi.advanceTimersByTimeAsync(5_000)
        })
        act(() => source.emitError())
        await act(async () => {
          await vi.advanceTimersByTimeAsync(4_999)
        })
        expect(fetch).not.toHaveBeenCalled()

        await act(async () => {
          await vi.advanceTimersByTimeAsync(1)
        })
        expect(gameClientState.getSnapshot(TEST_FIXTURES.gameId)).toEqual(
          snapshot(3, "Recovered by polling")
        )
        expect(fetch).toHaveBeenCalledOnce()
      })
    })

    describe("when fallback polling runs before EventSource reconnects", () => {
      let source: MockEventSource

      beforeEach(() => {
        vi.useFakeTimers()
        vi.mocked(fetch)
          .mockResolvedValueOnce(
            Response.json(snapshot(2, "Fallback snapshot"))
          )
          .mockResolvedValueOnce(Response.json(snapshot(3, "Polled snapshot")))
          .mockResolvedValueOnce(Response.json(snapshot(4, "Reconnected")))
        renderHook(() => useGameState(TEST_FIXTURES.gameId))
        source = MockEventSource.instances[0]
      })

      it("polls for snapshots until the event stream reopens", async () => {
        act(() => source.emitError())
        await act(async () => {
          await vi.advanceTimersByTimeAsync(9_999)
        })
        expect(fetch).not.toHaveBeenCalled()

        await act(async () => {
          await vi.advanceTimersByTimeAsync(1)
        })
        expect(gameClientState.getSnapshot(TEST_FIXTURES.gameId)).toEqual(
          snapshot(2, "Fallback snapshot")
        )

        await act(async () => {
          await vi.advanceTimersByTimeAsync(5_000)
        })
        expect(gameClientState.getSnapshot(TEST_FIXTURES.gameId)).toEqual(
          snapshot(3, "Polled snapshot")
        )

        act(() => source.emitOpen())
        await act(async () => {
          await vi.advanceTimersByTimeAsync(0)
        })
        expect(gameClientState.getSnapshot(TEST_FIXTURES.gameId)).toEqual(
          snapshot(4, "Reconnected")
        )

        await act(async () => {
          await vi.advanceTimersByTimeAsync(5_000)
        })
        expect(fetch).toHaveBeenCalledTimes(3)
      })
    })

    describe("when a fallback snapshot request fails", () => {
      let source: MockEventSource

      beforeEach(() => {
        vi.useFakeTimers()
        gameClientState.applySnapshot(snapshot(2, "Last accepted snapshot"))
        vi.mocked(fetch)
          .mockResolvedValueOnce(new Response(null, { status: 503 }))
          .mockResolvedValueOnce(
            Response.json(snapshot(3, "Recovered snapshot"))
          )
        renderHook(() => useGameState(TEST_FIXTURES.gameId))
        source = MockEventSource.instances[0]
      })

      it("retains the last accepted snapshot until a later poll succeeds", async () => {
        act(() => source.emitError())

        await act(async () => {
          await vi.advanceTimersByTimeAsync(10_000)
        })
        expect(gameClientState.getSnapshot(TEST_FIXTURES.gameId)).toEqual(
          snapshot(2, "Last accepted snapshot")
        )

        await act(async () => {
          await vi.advanceTimersByTimeAsync(5_000)
        })
        expect(gameClientState.getSnapshot(TEST_FIXTURES.gameId)).toEqual(
          snapshot(3, "Recovered snapshot")
        )
        expect(fetch).toHaveBeenCalledTimes(2)
      })
    })
  })

  describe("when a live game snapshot arrives before a fetch response", () => {
    let accepted: GameReadResponse

    beforeEach(async () => {
      let finishFetch: ((response: Response) => void) | undefined
      vi.mocked(fetch).mockImplementation(
        () =>
          new Promise<Response>((resolve) => {
            finishFetch = resolve
          })
      )
      renderHook(() => useGameState(TEST_FIXTURES.gameId))
      const source = MockEventSource.instances[0]

      act(() => source.emitOpen())
      accepted = snapshot(3, "Live revision")
      act(() => {
        source.emitMessage(
          JSON.stringify({
            type: GameEventType.STATE_CHANGED,
            data: accepted,
          })
        )
      })
      await act(async () => {
        finishFetch?.(Response.json(snapshot(2, "Delayed fetch")))
      })
    })

    it("retains the snapshot with the higher revision", () => {
      expect(gameClientState.getSnapshot(TEST_FIXTURES.gameId)).toEqual(
        accepted
      )
    })
  })

  describe("when an older live game update arrives late", () => {
    let accepted: GameReadResponse

    beforeEach(() => {
      renderHook(() => useGameState(TEST_FIXTURES.gameId))
      const source = MockEventSource.instances[0]
      accepted = snapshot(5, "Newest live update")

      act(() => {
        source.emitMessage(
          JSON.stringify({
            type: GameEventType.STATE_CHANGED,
            data: accepted,
          })
        )
        source.emitMessage(
          JSON.stringify({
            type: GameEventType.STATE_CHANGED,
            data: snapshot(4, "Late old update"),
          })
        )
      })
    })

    it("keeps the newest game snapshot", () => {
      expect(gameClientState.getSnapshot(TEST_FIXTURES.gameId)).toEqual(
        accepted
      )
    })
  })

  describe("when the event stream receives malformed JSON", () => {
    let source: MockEventSource

    beforeEach(() => {
      renderHook(() => useGameState(TEST_FIXTURES.gameId))
      source = MockEventSource.instances[0]
      act(() => source.emitMessage("{"))
    })

    it("ignores malformed JSON", () => {
      expect(gameClientState.getSnapshot(TEST_FIXTURES.gameId)).toBeNull()
      expect(source.closed).toBe(false)
    })
  })

  describe("when the event stream receives an unsupported event type", () => {
    let source: MockEventSource

    beforeEach(() => {
      renderHook(() => useGameState(TEST_FIXTURES.gameId))
      source = MockEventSource.instances[0]
      act(() =>
        source.emitMessage(JSON.stringify({ type: "broadcast", data: {} }))
      )
    })

    it("ignores unsupported event types", () => {
      expect(gameClientState.getSnapshot(TEST_FIXTURES.gameId)).toBeNull()
      expect(source.closed).toBe(false)
    })
  })

  describe("when the event stream receives an invalid game snapshot", () => {
    let source: MockEventSource

    beforeEach(() => {
      renderHook(() => useGameState(TEST_FIXTURES.gameId))
      source = MockEventSource.instances[0]
      act(() =>
        source.emitMessage(
          JSON.stringify({
            type: GameEventType.STATE_CHANGED,
            data: { gameId: TEST_FIXTURES.gameId, revision: -1 },
          })
        )
      )
    })

    it("ignores invalid game snapshots", () => {
      expect(gameClientState.getSnapshot(TEST_FIXTURES.gameId)).toBeNull()
      expect(source.closed).toBe(false)
    })
  })

  describe("when the hook is unmounted", () => {
    let source: MockEventSource
    let unmount: () => void

    beforeEach(() => {
      const hook = renderHook(() => useGameState(TEST_FIXTURES.gameId))
      source = MockEventSource.instances[0]
      unmount = hook.unmount
      unmount()
    })

    it("closes its EventSource connection", () => {
      expect(source.close).toHaveBeenCalledOnce()
    })
  })

  describe("when the hook is unmounted while the stream is open", () => {
    let source: MockEventSource
    let unmount: () => void

    beforeEach(async () => {
      vi.useFakeTimers()
      const hook = renderHook(() => useGameState(TEST_FIXTURES.gameId))
      source = MockEventSource.instances[0]
      unmount = hook.unmount
      act(() => source.emitOpen())
      await act(async () => {
        await vi.advanceTimersByTimeAsync(0)
      })
    })

    it("removes the heartbeat event listener", () => {
      unmount()

      expect(source.emitEvent(SSE_HEARTBEAT_EVENT)).toBe(0)
    })

    it("clears the liveness timeout", async () => {
      unmount()

      await act(async () => {
        await vi.advanceTimersByTimeAsync(SSE_HEARTBEAT_TIMEOUT_MS)
      })

      expect(fetch).toHaveBeenCalledOnce()
    })
  })

  describe("when the hook is unmounted during fallback polling", () => {
    let source: MockEventSource
    let unmount: () => void
    let fetchCallCount: number

    beforeEach(async () => {
      vi.useFakeTimers()
      const hook = renderHook(() => useGameState(TEST_FIXTURES.gameId))
      source = MockEventSource.instances[0]
      unmount = hook.unmount
      act(() => source.emitError())

      await act(async () => {
        await vi.advanceTimersByTimeAsync(10_000)
      })
      fetchCallCount = vi.mocked(fetch).mock.calls.length
      unmount()

      await act(async () => {
        await vi.advanceTimersByTimeAsync(5_000)
      })
    })

    it("closes EventSource and stops fallback polling", () => {
      expect(source.close).toHaveBeenCalledOnce()
      expect(fetch).toHaveBeenCalledTimes(fetchCallCount)
    })
  })

  describe("when the authenticated game request reports unauthorized", () => {
    let source: MockEventSource

    beforeEach(async () => {
      vi.useFakeTimers()
      vi.mocked(fetch).mockResolvedValue(new Response(null, { status: 401 }))
      renderHook(() => useGameState(TEST_FIXTURES.gameId))
      source = MockEventSource.instances[0]
      act(() => source.emitError())
      await act(async () => {
        await vi.advanceTimersByTimeAsync(10_000)
      })
      await vi.waitFor(() => expect(source.close).toHaveBeenCalledOnce())
    })

    it("closes EventSource", () => {
      expect(source.closed).toBe(true)
    })
  })

  describe("when the game is no longer available", () => {
    let source: MockEventSource

    beforeEach(async () => {
      vi.useFakeTimers()
      gameClientState.applySnapshot(snapshot(4, "Old game"))
      vi.mocked(fetch).mockResolvedValue(new Response(null, { status: 404 }))
      renderHook(() => useGameState(TEST_FIXTURES.gameId))
      source = MockEventSource.instances[0]
      act(() => source.emitError())
      await act(async () => {
        await vi.advanceTimersByTimeAsync(10_000)
      })
      await vi.waitFor(() => expect(source.close).toHaveBeenCalledOnce())
    })

    it("clears that game's accepted state", () => {
      expect(source.closed).toBe(true)
      expect(gameClientState.getSnapshot(TEST_FIXTURES.gameId)).toBeNull()
    })
  })

  describe("when the game request fails transiently", () => {
    let source: MockEventSource
    let accepted: GameReadResponse

    beforeEach(async () => {
      vi.useFakeTimers()
      accepted = snapshot(4, "Accepted")
      gameClientState.applySnapshot(accepted)
      vi.mocked(fetch).mockResolvedValue(new Response(null, { status: 503 }))
      renderHook(() => useGameState(TEST_FIXTURES.gameId))
      source = MockEventSource.instances[0]
      act(() => source.emitError())
      await act(async () => {
        await vi.advanceTimersByTimeAsync(10_000)
      })
      await vi.waitFor(() => expect(fetch).toHaveBeenCalledOnce())
    })

    it("retains the last accepted snapshot after a transient request failure", () => {
      expect(source.closed).toBe(false)
      expect(gameClientState.getSnapshot(TEST_FIXTURES.gameId)).toEqual(
        accepted
      )
    })
  })
})
