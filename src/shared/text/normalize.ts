export interface NormalizedContent {
  spaced: string
  compact: string
}

export function normalizeWhitespace(value: string): string {
  return value.trim().replace(/\s+/g, " ")
}

export function normalizeLooseText(value: string): NormalizedContent {
  const decomposed = value
    .normalize("NFKD")
    .normalize("NFD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
  const lettersAndDigits = decomposed.replace(/[^\p{Letter}\p{Number}]+/gu, " ")
  const spaced = normalizeWhitespace(lettersAndDigits)
  const compact = spaced.replace(/[^\p{Letter}\p{Number}]/gu, "")
  return { spaced, compact }
}
