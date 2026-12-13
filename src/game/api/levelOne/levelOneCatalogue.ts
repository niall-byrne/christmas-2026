import "server-only"
import { z } from "zod"
import catalogueJson from "@/game/api/levelOne/level-1-christmas-carols-phrases.json"
import { normalizeLooseText } from "@/shared/text/normalize"

export interface LevelOneLyric {
  id: string
  title: string
  prompt: string
  answers: string[]
}

export function normalizeLevelOneAnswer(value: string) {
  return normalizeLooseText(value)
}

const LevelOneCatalogueSchema = z
  .object({
    level: z.literal("level1"),
    version: z.string().min(1),
    prompt_style: z.string().min(1),
    count: z.number().int().positive(),
    lyrics: z
      .array(
        z
          .object({
            id: z.string().trim().min(1),
            carol: z.string().trim().min(1),
            prompt: z.string().trim().min(1),
            answers: z.array(z.string().trim().min(1)).min(1),
          })
          .strict()
      )
      .min(1),
  })
  .strict()
  .superRefine((catalogue, context) => {
    if (catalogue.lyrics.length !== catalogue.count) {
      context.addIssue({ code: "custom", message: "catalogue count mismatch" })
    }
    const ids = new Set<string>()
    for (const [index, lyric] of catalogue.lyrics.entries()) {
      if (ids.has(lyric.id)) {
        context.addIssue({
          code: "custom",
          message: "duplicate lyric id",
          path: ["lyrics", index, "id"],
        })
      }
      ids.add(lyric.id)
      for (const [answerIndex, answer] of lyric.answers.entries()) {
        if (!normalizeLevelOneAnswer(answer).compact) {
          context.addIssue({
            code: "custom",
            message: "accepted answer must normalize to content",
            path: ["lyrics", index, "answers", answerIndex],
          })
        }
      }
    }
  })

export const parseLevelOneCatalogue = (value: unknown) =>
  LevelOneCatalogueSchema.parse(value)

const catalogue = parseLevelOneCatalogue(catalogueJson)

export const LEVEL_ONE_LYRICS: LevelOneLyric[] = catalogue.lyrics.map(
  (lyric) => ({
    id: lyric.id,
    title: lyric.carol,
    prompt: lyric.prompt,
    answers: lyric.answers,
  })
)

export const LEVEL_ONE_LYRIC_IDS = LEVEL_ONE_LYRICS.map((lyric) => lyric.id)

export function levelOneAnswerMatches(
  lyric: LevelOneLyric,
  answer: string
): boolean {
  const submitted = normalizeLevelOneAnswer(answer)
  if (!submitted.spaced && !submitted.compact) return false
  return lyric.answers.some((accepted) => {
    const normalized = normalizeLevelOneAnswer(accepted)
    return (
      submitted.spaced === normalized.spaced ||
      submitted.compact === normalized.compact
    )
  })
}
