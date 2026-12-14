import { act, cleanup, renderHook } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { useLevelOneReady } from "@/game/ui/state/hooks/levelOne/useLevelOneReady"

describe("useLevelOneReady", () => {
  afterEach(cleanup)

  it("exposes snapshot false readiness", () => {
    const hook = renderHook(() => useLevelOneReady(false, vi.fn(), vi.fn()))
    expect(hook.result.current.ready).toBe(false)
  })

  it("exposes snapshot true readiness", () => {
    const hook = renderHook(() => useLevelOneReady(true, vi.fn(), vi.fn()))
    expect(hook.result.current.ready).toBe(true)
  })

  it("exposes unknown readiness while snapshot state is absent", () => {
    const hook = renderHook(() => useLevelOneReady(null, vi.fn(), vi.fn()))
    expect(hook.result.current.ready).toBeNull()
  })

  it("calls the Ready mutation without optimistic local state", async () => {
    const onReady = vi.fn().mockResolvedValue({
      roundStatus: "level_instructions",
      ready: true,
      roundStartedAt: null,
      roundEndsAt: null,
    })
    const hook = renderHook(() => useLevelOneReady(false, onReady, vi.fn()))

    await act(async () => {
      await hook.result.current.setReadyForRound()
    })

    expect(onReady).toHaveBeenCalledOnce()
    expect(hook.result.current.ready).toBe(false)
  })

  it("calls the Wait mutation without optimistic local state", async () => {
    const onWait = vi.fn().mockResolvedValue({
      roundStatus: "level_instructions",
      ready: false,
      roundStartedAt: null,
      roundEndsAt: null,
    })
    const hook = renderHook(() => useLevelOneReady(true, vi.fn(), onWait))

    await act(async () => {
      await hook.result.current.waitForRound()
    })

    expect(onWait).toHaveBeenCalledOnce()
    expect(hook.result.current.ready).toBe(true)
  })
})
