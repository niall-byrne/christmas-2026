import { act, cleanup, renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { useLevelOneStatusModal } from "@/game/ui/state/hooks/levelOne/useLevelOneStatusModal"

describe("useLevelOneStatusModal", () => {
  afterEach(cleanup)

  describe("when a mutation error is visible", () => {
    let hook: ReturnType<
      typeof renderHook<ReturnType<typeof useLevelOneStatusModal>, unknown>
    >

    beforeEach(() => {
      hook = renderHook(() => useLevelOneStatusModal("Could not update."))
    })

    it("shows the error", () => {
      expect(hook.result.current.visibleError).toBe("Could not update.")
    })

    describe("when dismissed", () => {
      beforeEach(() => {
        act(() => hook.result.current.dismissError())
      })

      it("hides the error without changing the server state", () => {
        expect(hook.result.current.visibleError).toBeNull()
      })
    })
  })
})
