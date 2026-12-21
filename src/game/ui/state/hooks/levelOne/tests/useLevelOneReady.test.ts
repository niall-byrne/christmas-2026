import {
  act,
  cleanup,
  renderHook,
  type RenderHookResult,
} from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { LevelOneReadyResponse } from "@/contracts/game/api/data/levelOne"
import { useLevelOneReady } from "@/game/ui/state/hooks/levelOne/useLevelOneReady"

describe("useLevelOneReady", () => {
  afterEach(cleanup)

  describe("when the snapshot reports not ready", () => {
    let hook: RenderHookResult<ReturnType<typeof useLevelOneReady>, unknown>

    beforeEach(() => {
      hook = renderHook(() => useLevelOneReady(false, vi.fn(), vi.fn()))
    })

    it("exposes false readiness", () => {
      expect(hook.result.current.ready).toBe(false)
    })
  })

  describe("when the snapshot reports ready", () => {
    let hook: RenderHookResult<ReturnType<typeof useLevelOneReady>, unknown>

    beforeEach(() => {
      hook = renderHook(() => useLevelOneReady(true, vi.fn(), vi.fn()))
    })

    it("exposes true readiness", () => {
      expect(hook.result.current.ready).toBe(true)
    })
  })

  describe("when snapshot readiness is absent", () => {
    let hook: RenderHookResult<ReturnType<typeof useLevelOneReady>, unknown>

    beforeEach(() => {
      hook = renderHook(() => useLevelOneReady(null, vi.fn(), vi.fn()))
    })

    it("exposes unknown readiness", () => {
      expect(hook.result.current.ready).toBeNull()
    })
  })

  describe("when the Ready mutation is called", () => {
    let hook: RenderHookResult<ReturnType<typeof useLevelOneReady>, unknown>
    let onReady: () => Promise<LevelOneReadyResponse | null>

    beforeEach(async () => {
      onReady = vi
        .fn<() => Promise<LevelOneReadyResponse | null>>()
        .mockResolvedValue({
          roundStatus: "level_instructions",
          ready: true,
          roundStartedAt: null,
          roundEndsAt: null,
        })
      hook = renderHook(() => useLevelOneReady(false, onReady, vi.fn()))
      await act(async () => {
        await hook.result.current.setReadyForRound()
      })
    })

    it("calls Ready without optimistic local state", () => {
      expect(onReady).toHaveBeenCalledOnce()
      expect(hook.result.current.ready).toBe(false)
    })
  })

  describe("when the Wait mutation is called", () => {
    let hook: RenderHookResult<ReturnType<typeof useLevelOneReady>, unknown>
    let onWait: () => Promise<LevelOneReadyResponse | null>

    beforeEach(async () => {
      onWait = vi
        .fn<() => Promise<LevelOneReadyResponse | null>>()
        .mockResolvedValue({
          roundStatus: "level_instructions",
          ready: false,
          roundStartedAt: null,
          roundEndsAt: null,
        })
      hook = renderHook(() => useLevelOneReady(true, vi.fn(), onWait))
      await act(async () => {
        await hook.result.current.waitForRound()
      })
    })

    it("calls Wait without optimistic local state", () => {
      expect(onWait).toHaveBeenCalledOnce()
      expect(hook.result.current.ready).toBe(true)
    })
  })
})
