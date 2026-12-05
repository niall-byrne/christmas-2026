import { beforeEach, describe, expect, it } from "vitest"
import { ApiErrorCode } from "@/contracts/game/api/data"
import { MessageTextSchema } from "@/schemas/game/api/data/message"

describe("MessageTextSchema", () => {
  const TEST_FIXTURES = {
    validText: "A message for the game",
  } as const

  let result: ReturnType<typeof MessageTextSchema.safeParse>

  describe("when text contains surrounding whitespace", () => {
    beforeEach(() => {
      result = MessageTextSchema.safeParse(`  ${TEST_FIXTURES.validText}  `)
    })

    it("trims the text before returning it", () => {
      expect(result).toEqual({
        success: true,
        data: TEST_FIXTURES.validText,
      })
    })
  })

  describe("when text contains 160 Unicode code points", () => {
    beforeEach(() => {
      result = MessageTextSchema.safeParse("😀".repeat(160))
    })

    it("accepts the text", () => {
      expect(result.success).toBe(true)
    })
  })

  describe("when text contains 161 Unicode code points", () => {
    beforeEach(() => {
      result = MessageTextSchema.safeParse("😀".repeat(161))
    })

    it("returns INVALID_MESSAGE", () => {
      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.issues[0]?.message).toBe(
          ApiErrorCode.INVALID_MESSAGE
        )
      }
    })
  })

  describe("when text contains only whitespace", () => {
    beforeEach(() => {
      result = MessageTextSchema.safeParse("   ")
    })

    it("returns INVALID_MESSAGE", () => {
      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.issues[0]?.message).toBe(
          ApiErrorCode.INVALID_MESSAGE
        )
      }
    })
  })

  describe("when text contains an ASCII control character", () => {
    beforeEach(() => {
      result = MessageTextSchema.safeParse("Hello\tthere")
    })

    it("returns INVALID_MESSAGE", () => {
      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.issues[0]?.message).toBe(
          ApiErrorCode.INVALID_MESSAGE
        )
      }
    })
  })

  describe("when text contains ordinary spaces", () => {
    beforeEach(() => {
      result = MessageTextSchema.safeParse("Hello there")
    })

    it("accepts the text", () => {
      expect(result.success).toBe(true)
    })
  })
})
