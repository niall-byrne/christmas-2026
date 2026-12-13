// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest"
import {
  normalizeLooseText,
  normalizeWhitespace,
} from "@/shared/text/normalize"

describe("string normalization", () => {
  const TEST_FIXTURES = {
    paddedText: "  Don't—Stop!  ",
  } as const

  describe("when loose text contains accents punctuation and spacing", () => {
    let normalized: ReturnType<typeof normalizeLooseText>

    beforeEach(() => {
      normalized = normalizeLooseText(TEST_FIXTURES.paddedText)
    })

    it("returns spaced and compact forms", () => {
      expect(normalized).toEqual({ spaced: "don t stop", compact: "dontstop" })
    })
  })

  describe("when whitespace is normalized", () => {
    it("trims and collapses whitespace", () => {
      expect(normalizeWhitespace("  one\n  two  ")).toBe("one two")
    })
  })
})
