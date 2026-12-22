import { act, cleanup, renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { useDisclosure } from "@/ui/hooks/useDisclosure"

type DisclosureHook = ReturnType<
  typeof renderHook<ReturnType<typeof useDisclosure>, unknown>
>

describe("useDisclosure", () => {
  afterEach(cleanup)

  describe("by default", () => {
    let hook: DisclosureHook

    beforeEach(() => {
      hook = renderHook(() => useDisclosure())
    })

    it("starts closed", () => {
      expect(hook.result.current.open).toBe(false)
    })
  })

  describe("when initially open", () => {
    let hook: DisclosureHook

    beforeEach(() => {
      hook = renderHook(() => useDisclosure(true))
    })

    it("starts open", () => {
      expect(hook.result.current.open).toBe(true)
    })
  })

  describe("when shown", () => {
    let hook: DisclosureHook

    beforeEach(() => {
      hook = renderHook(() => useDisclosure())
      act(() => hook.result.current.show())
    })

    it("opens", () => {
      expect(hook.result.current.open).toBe(true)
    })
  })

  describe("when hidden", () => {
    let hook: DisclosureHook

    beforeEach(() => {
      hook = renderHook(() => useDisclosure(true))
      act(() => hook.result.current.hide())
    })

    it("closes", () => {
      expect(hook.result.current.open).toBe(false)
    })
  })

  describe("when toggled", () => {
    let hook: DisclosureHook

    beforeEach(() => {
      hook = renderHook(() => useDisclosure())
      act(() => hook.result.current.toggle())
    })

    it("switches the open state", () => {
      expect(hook.result.current.open).toBe(true)
    })
  })
})
