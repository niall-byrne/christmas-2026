import { normalizeWhitespace } from "@/shared/text/normalize"

export function cardEntrySerialize(
  recipient: string,
  identifier: string
): string {
  return JSON.stringify({
    recipient: normalizeWhitespace(recipient),
    identifier: normalizeWhitespace(identifier),
  })
}
