import { z } from "zod"
import { ApiErrorCode } from "@/contracts/game/api/data"

export const MessageTextSchema = z
  .string({ error: ApiErrorCode.INVALID_MESSAGE })
  .superRefine((text, context) => {
    if (
      Array.from(text).some((character) => {
        const codePoint = character.codePointAt(0) ?? 0
        return codePoint < 0x20 || codePoint === 0x7f
      })
    ) {
      context.addIssue({
        code: "custom",
        message: ApiErrorCode.INVALID_MESSAGE,
      })
    }
  })
  .transform((text) => text.trim())
  .refine(
    (text) => {
      const length = Array.from(text).length
      return length >= 1 && length <= 160
    },
    { message: ApiErrorCode.INVALID_MESSAGE }
  )

export const SendGameMessageRequestSchema = z.object({
  text: MessageTextSchema,
})

export type SendGameMessageRequest = z.infer<
  typeof SendGameMessageRequestSchema
>
