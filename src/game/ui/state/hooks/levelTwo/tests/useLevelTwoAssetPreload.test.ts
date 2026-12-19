import { cleanup, renderHook, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { useLevelTwoAssetPreload } from "@/game/ui/state/hooks/levelTwo/useLevelTwoAssetPreload"

describe("useLevelTwoAssetPreload", () => {
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  describe("when every asset loads", () => {
    beforeEach(() => {
      vi.stubGlobal(
        "Image",
        class {
          onload: (() => void) | null = null
          onerror: (() => void) | null = null
          set src(_value: string) {
            queueMicrotask(() => this.onload?.())
          }
        }
      )
    })

    it("sets the asset status to ready", async () => {
      const hook = renderHook(() => useLevelTwoAssetPreload())

      await waitFor(() => {
        expect(hook.result.current).toBe("ready")
      })
    })
  })

  describe("when an asset fails", () => {
    beforeEach(() => {
      vi.stubGlobal(
        "Image",
        class {
          onload: (() => void) | null = null
          onerror: (() => void) | null = null
          set src(_value: string) {
            queueMicrotask(() => this.onerror?.())
          }
        }
      )
    })

    it("sets the asset status to error", async () => {
      const hook = renderHook(() => useLevelTwoAssetPreload())

      await waitFor(() => {
        expect(hook.result.current).toBe("error")
      })
    })
  })
})
