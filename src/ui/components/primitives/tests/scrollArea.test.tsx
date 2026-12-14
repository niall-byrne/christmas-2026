import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"
import { ScrollArea } from "@/ui/components/primitives/scrollArea"

describe("ScrollArea", () => {
  afterEach(cleanup)

  it("provides a labeled keyboard-focusable scroll region", () => {
    render(
      <ScrollArea label="Level 1 instructions" maxHeight="50dvh">
        <p>Instructions</p>
      </ScrollArea>
    )

    const region = screen.getByRole("region", {
      name: "Level 1 instructions",
    })
    expect(region.tabIndex).toBe(0)
    expect(region.style.maxHeight).toBe("50dvh")
  })
})
