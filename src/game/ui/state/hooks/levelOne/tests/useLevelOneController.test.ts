import { act, cleanup, renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
  GAME_LOBBY_LEVEL,
  type GameReadResponse,
} from "@/contracts/game/api/data/game"
import { gameClientState } from "@/game/ui/state/clientState"
import { useLevelOneController } from "@/game/ui/state/hooks/levelOne/useLevelOneController"

describe("useLevelOneController", () => {
  const TEST_FIXTURES = {
    gameId: "a1b2c3d4e5f6g7h8i9j0k1l2",
    createdAt: "2026-12-12T12:00:00.000Z",
  } as const

  function snapshot(revision: number): GameReadResponse {
    return {
      game: {
        gameId: TEST_FIXTURES.gameId,
        name: "Recovery game",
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

  afterEach(() => {
    cleanup()
    gameClientState.clearSnapshot(TEST_FIXTURES.gameId)
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  describe.each([
    {
      label: "ready confirmation",
      actAction: (result: ReturnType<typeof useLevelOneController>) =>
        result.setReadyForRound(),
      suffix: "/levels/1/ready",
      options: { method: "POST" },
    },
    {
      label: "waiting cancellation",
      actAction: (result: ReturnType<typeof useLevelOneController>) =>
        result.waitForRound(),
      suffix: "/levels/1/ready",
      options: { method: "DELETE" },
    },
    {
      label: "next lyric",
      actAction: (result: ReturnType<typeof useLevelOneController>) =>
        result.drawNextLyric(),
      suffix: "/levels/1/next",
      options: { method: "POST" },
    },
    {
      label: "pass",
      actAction: (result: ReturnType<typeof useLevelOneController>) =>
        result.passLyric(),
      suffix: "/levels/1/pass",
      options: { method: "POST" },
    },
    {
      label: "recap done",
      actAction: (result: ReturnType<typeof useLevelOneController>) =>
        result.finishLevelOne(),
      suffix: "/levels/1/done",
      options: { method: "POST" },
    },
  ])("when $label is performed", ({ actAction, suffix, options }) => {
    let fetchMock: ReturnType<typeof vi.fn>

    beforeEach(async () => {
      fetchMock = vi.fn().mockImplementation(async (input: string) => {
        if (input.endsWith(suffix)) {
          return new Response(JSON.stringify({ ok: true }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          })
        }
        return new Response(JSON.stringify({}), { status: 200 })
      })
      vi.stubGlobal("fetch", fetchMock)
      const hook = renderHook(() => useLevelOneController("game-1"))
      await act(async () => {
        await actAction(hook.result.current)
      })
    })

    it("calls the exact resource and method", () => {
      expect(fetchMock).toHaveBeenCalledWith(
        `/api/v1/games/game-1${suffix}`,
        options
      )
    })
  })

  describe("when an answer is submitted", () => {
    let fetchMock: ReturnType<typeof vi.fn>

    beforeEach(async () => {
      fetchMock = vi.fn().mockImplementation(async (input: string) => {
        if (input.endsWith("/levels/1/answer")) {
          return new Response(
            JSON.stringify({
              correct: true,
              award: 150,
              teamScore: 150,
              tier: "gold",
            }),
            {
              status: 200,
              headers: {
                "Content-Type": "application/json",
                Date: "Sat, 12 Dec 2026 12:00:00 GMT",
              },
            }
          )
        }
        return new Response(JSON.stringify({}), { status: 200 })
      })
      vi.stubGlobal("fetch", fetchMock)
      const hook = renderHook(() => useLevelOneController("game-1"))
      await act(async () => {
        await hook.result.current.answerLyric("Silent night")
      })
    })

    it("submits only the answer text", () => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/v1/games/game-1/levels/1/answer",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ answer: "Silent night" }),
        }
      )
    })
  })

  describe("when a mutation returns a structured error", () => {
    let state: { current: ReturnType<typeof useLevelOneController> }

    beforeEach(async () => {
      vi.stubGlobal(
        "fetch",
        vi.fn().mockImplementation(async (input: string) => {
          if (input.endsWith("/levels/1/answer")) {
            return new Response(
              JSON.stringify({
                code: "NO_ACTIVE_ITEM",
                message: "No active lyric",
              }),
              { status: 409, headers: { "Content-Type": "application/json" } }
            )
          }
          return new Response(JSON.stringify({}), { status: 200 })
        })
      )
      const hook = renderHook(() => useLevelOneController("game-1"))
      await act(async () => {
        await hook.result.current.answerLyric("Silent night")
      })
      state = hook.result
    })

    it("stores the server mutation message inline", () => {
      expect(state.current.mutationError).toBe("No active lyric")
    })
  })

  describe.each([
    {
      status: 401,
      terminalError: "unauthorized" as const,
      label: "unauthorized",
    },
    { status: 404, terminalError: "not-found" as const, label: "not found" },
  ])("when a mutation is $label", ({ status, terminalError }) => {
    let state: { current: ReturnType<typeof useLevelOneController> }

    beforeEach(async () => {
      vi.stubGlobal(
        "fetch",
        vi.fn().mockImplementation(
          async () =>
            new Response(JSON.stringify({ message: "Terminal" }), {
              status,
              headers: { "Content-Type": "application/json" },
            })
        )
      )
      const hook = renderHook(() => useLevelOneController("game-1"))
      await act(async () => {
        await hook.result.current.answerLyric("Silent night")
      })
      state = hook.result
    })

    it("sets the terminal state", () => {
      expect(state.current.terminalError).toBe(terminalError)
    })
  })

  describe.each([
    { label: "unauthorized", status: 401, terminalError: "unauthorized" },
    { label: "not found", status: 404, terminalError: "not-found" },
  ])("when snapshot fetch is $label", ({ status, terminalError }) => {
    let state: { current: ReturnType<typeof useLevelOneController> }

    beforeEach(async () => {
      vi.useFakeTimers()
      vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValue(
          new Response(JSON.stringify({ message: "Terminal" }), {
            status,
            headers: { "Content-Type": "application/json" },
          })
        )
      )
      const hook = renderHook(() => useLevelOneController("game-1"))
      await act(async () => {
        await vi.runOnlyPendingTimersAsync()
      })
      state = hook.result
    })

    it("sets terminal snapshot state", () => {
      expect(state.current.terminalError).toBe(terminalError)
    })

    it("retry reattempts snapshot fetch", async () => {
      await act(async () => {
        await state.current.retryTerminal()
      })
      expect(globalThis.fetch).toHaveBeenCalled()
    })
  })

  describe("when snapshot fetch returns a server error", () => {
    let state: { current: ReturnType<typeof useLevelOneController> }

    beforeEach(async () => {
      vi.useFakeTimers()
      vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValue(
          new Response(JSON.stringify({ message: "Unavailable" }), {
            status: 500,
            headers: { "Content-Type": "application/json" },
          })
        )
      )
      const hook = renderHook(() => useLevelOneController("game-1"))
      await act(async () => {
        await vi.runOnlyPendingTimersAsync()
      })
      state = hook.result
    })

    it("sets snapshot error state", () => {
      expect(state.current.snapshotError).toBe(true)
    })

    it("retry reattempts snapshot fetch", async () => {
      await act(async () => {
        await state.current.retryTerminal()
      })
      expect(globalThis.fetch).toHaveBeenCalled()
    })
  })

  describe("when retry receives a stale valid snapshot", () => {
    let state: { current: ReturnType<typeof useLevelOneController> }

    beforeEach(async () => {
      vi.useFakeTimers()
      gameClientState.applySnapshot(snapshot(2))
      vi.stubGlobal(
        "fetch",
        vi
          .fn()
          .mockResolvedValueOnce(
            new Response(JSON.stringify({ message: "Unavailable" }), {
              status: 500,
              headers: { "Content-Type": "application/json" },
            })
          )
          .mockResolvedValueOnce(
            new Response(JSON.stringify(snapshot(2)), {
              status: 200,
              headers: { "Content-Type": "application/json" },
            })
          )
      )
      const hook = renderHook(() => useLevelOneController(TEST_FIXTURES.gameId))
      await act(async () => {
        await vi.runOnlyPendingTimersAsync()
      })
      state = hook.result
      await act(async () => {
        await state.current.retryTerminal()
      })
    })

    it("clears snapshot error state", () => {
      expect(state.current.snapshotError).toBe(false)
    })
  })

  describe("when retry receives an invalid snapshot", () => {
    let state: { current: ReturnType<typeof useLevelOneController> }

    beforeEach(async () => {
      vi.useFakeTimers()
      vi.stubGlobal(
        "fetch",
        vi
          .fn()
          .mockResolvedValueOnce(
            new Response(JSON.stringify({ message: "Unavailable" }), {
              status: 500,
              headers: { "Content-Type": "application/json" },
            })
          )
          .mockResolvedValueOnce(
            new Response(JSON.stringify({ invalid: true }), {
              status: 200,
              headers: { "Content-Type": "application/json" },
            })
          )
      )
      const hook = renderHook(() => useLevelOneController(TEST_FIXTURES.gameId))
      await act(async () => {
        await vi.runOnlyPendingTimersAsync()
      })
      state = hook.result
      await act(async () => {
        await state.current.retryTerminal()
      })
    })

    it("keeps snapshot error state", () => {
      expect(state.current.snapshotError).toBe(true)
    })
  })

  describe("when the network rejects a mutation", () => {
    let state: { current: ReturnType<typeof useLevelOneController> }

    beforeEach(async () => {
      vi.stubGlobal(
        "fetch",
        vi.fn().mockImplementation(async (input: string) => {
          if (input.endsWith("/levels/1/answer")) {
            throw new Error("offline")
          }
          return new Response(JSON.stringify({}), { status: 200 })
        })
      )
      const hook = renderHook(() => useLevelOneController("game-1"))
      await act(async () => {
        await hook.result.current.answerLyric("Silent night")
      })
      state = hook.result
    })

    it("shows the generic unexpected-error copy", () => {
      expect(state.current.mutationError).toBe(
        "Something went wrong. Please try again."
      )
    })
  })

  describe("when the server Date header is received", () => {
    let state: { current: ReturnType<typeof useLevelOneController> }

    beforeEach(async () => {
      vi.stubGlobal(
        "fetch",
        vi.fn().mockImplementation(async (input: string) => {
          if (input.endsWith("/levels/1/answer")) {
            return new Response(
              JSON.stringify({
                correct: true,
                award: 150,
                teamScore: 150,
                tier: "gold",
              }),
              {
                status: 200,
                headers: {
                  "Content-Type": "application/json",
                  Date: "Sat, 12 Dec 2026 12:00:10 GMT",
                },
              }
            )
          }
          return new Response(JSON.stringify({}), { status: 200 })
        })
      )
      vi.useFakeTimers()
      vi.setSystemTime(new Date("2026-12-12T12:00:00.000Z"))
      const hook = renderHook(() => useLevelOneController("game-1"))
      await act(async () => {
        await hook.result.current.answerLyric("Silent night")
      })
      state = hook.result
    })

    it("derives and stores the server clock offset", () => {
      expect(state.current.serverOffsetMs).toBe(10_000)
    })
  })
})
