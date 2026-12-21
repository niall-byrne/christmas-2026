import { act, cleanup, renderHook } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"
import { useLevelThreeTabs } from "@/game/ui/state/hooks/levelThree/useLevelThreeTabs"

describe("useLevelThreeTabs", () => {
  afterEach(cleanup)

  it("starts on Team Scores", () => {
    const { result } = renderHook(() => useLevelThreeTabs())

    expect(result.current.activeTab).toBe("Team Scores")
  })

  it("changes the active tab", () => {
    const { result } = renderHook(() => useLevelThreeTabs())

    act(() => result.current.setActiveTab("Card Delivery"))

    expect(result.current.activeTab).toBe("Card Delivery")
  })
})
