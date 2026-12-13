// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest"
import {
  LEVEL_ONE_LYRICS,
  levelOneAnswerMatches,
  normalizeLevelOneAnswer,
  parseLevelOneCatalogue,
} from "@/game/api/levelOne/levelOneCatalogue"

type CatalogueFixture = {
  level: string
  version: string
  prompt_style: string
  count: number
  lyrics: Array<{
    id: string
    carol: string
    prompt: string
    answers: string[]
  }>
}

type CatalogueMutation = (value: CatalogueFixture) => unknown

describe("Level One lyric catalogue", () => {
  const TEST_FIXTURES = {
    lyricCount: 30,
  }

  describe("when the catalogue is loaded", () => {
    let lyrics: typeof LEVEL_ONE_LYRICS

    beforeEach(() => {
      lyrics = LEVEL_ONE_LYRICS
    })

    it("loads the validated 30-lyric catalogue", () => {
      expect(lyrics).toHaveLength(TEST_FIXTURES.lyricCount)
      expect(new Set(lyrics.map((lyric) => lyric.id)).size).toBe(
        TEST_FIXTURES.lyricCount
      )
    })
  })

  describe.each([
    {
      label: "a missing answer",
      mutate: ((value: CatalogueFixture) => ({
        ...value,
        lyrics: value.lyrics.map((lyric, index) =>
          index === 0 ? { ...lyric, answers: [] } : lyric
        ),
      })) satisfies CatalogueMutation,
    },
    {
      label: "a duplicate lyric id",
      mutate: ((value: CatalogueFixture) => ({
        ...value,
        lyrics: value.lyrics.map((lyric, index) =>
          index === 1 ? { ...lyric, id: value.lyrics[0].id } : lyric
        ),
      })) satisfies CatalogueMutation,
    },
    {
      label: "an incorrect count",
      mutate: ((value: CatalogueFixture) => ({
        ...value,
        count: value.count + 1,
      })) satisfies CatalogueMutation,
    },
  ])("when the catalogue contains $label", ({ mutate }) => {
    it("rejects the catalogue before it is used", () => {
      const source = {
        level: "level1",
        version: "1.0.0",
        prompt_style: "test",
        count: 2,
        lyrics: [
          {
            id: "carol_01",
            carol: "Title",
            prompt: "___",
            answers: ["answer"],
          },
          {
            id: "carol_02",
            carol: "Other",
            prompt: "___",
            answers: ["other"],
          },
        ],
      }
      expect(() => parseLevelOneCatalogue(mutate(source))).toThrow()
    })
  })

  describe("when an answer contains accents, punctuation, and spacing", () => {
    let normalized: ReturnType<typeof normalizeLevelOneAnswer>

    beforeEach(() => {
      normalized = normalizeLevelOneAnswer("  Don't—Stop!  ")
    })

    it("creates spaced and compact normalized forms", () => {
      expect(normalized).toEqual({
        spaced: "don t stop",
        compact: "dontstop",
      })
    })
  })

  describe("when an answer contains no letters or digits", () => {
    let normalized: ReturnType<typeof normalizeLevelOneAnswer>

    beforeEach(() => {
      normalized = normalizeLevelOneAnswer("! — ...")
    })

    it("creates empty normalized forms", () => {
      expect(normalized).toEqual({
        spaced: "",
        compact: "",
      })
    })
  })

  describe("when prompts are formatted for answer words", () => {
    let mismatchedBlankCounts: string[]

    beforeEach(() => {
      mismatchedBlankCounts = LEVEL_ONE_LYRICS.filter((lyric) => {
        const blankCount = (lyric.prompt.match(/___/g) ?? []).length
        const answerWordCount = lyric.answers[0]
          .replace(/-/g, " ")
          .split(/\s+/).length
        return blankCount !== answerWordCount
      }).map((lyric) => lyric.id)
    })

    it("uses one blank for every word in the first answer variant", () => {
      expect(mismatchedBlankCounts).toEqual([])
    })
  })

  describe("when a submitted answer uses a hyphen", () => {
    let lyric: (typeof LEVEL_ONE_LYRICS)[number]
    let matches: boolean

    beforeEach(() => {
      lyric = LEVEL_ONE_LYRICS.find((entry) => entry.id === "carol_02")!
      matches = levelOneAnswerMatches(lyric, "One-horse open-sleigh")
    })

    it("matches an accepted normalized variant", () => {
      expect(matches).toBe(true)
    })
  })
})
