import { beforeEach, describe, expect, it } from "vitest"
import { ApiErrorCode } from "@/contracts/game/api/data"
import {
  GAME_COMPLETE_LEVEL,
  GAME_LOBBY_LEVEL,
} from "@/contracts/game/api/data/game"
import {
  GameNameSchema,
  GameLevelSchema,
  GamePasswordSchema,
  GameCreateBodySchema,
  GameRematchBodySchema,
  GameJoinBodySchema,
  GameUpdateBodySchema,
  GameParamsSchema,
  GameHashSchema,
  GameReadResponseSchema,
} from "@/schemas/game/api/data/game"

const VALID_GAME_ID = "a1b2c3d4e5f6g7h8i9j0k1l2"
const VALID_TEAM_ID = "z9y8x7w6v5u4t3s2r1q0p9o8"
const VALID_PLAYER_ID = "m1n2b3v4c5x6z7l8k9j0h1g2"
const VALID_CARDS = [
  { recipient: "Alice", identifier: "Gold Star" },
  { recipient: "Bob", identifier: "Pine Tree" },
]

describe("game schemas", () => {
  describe("GameNameSchema", () => {
    it("accepts valid names and trims surrounding whitespace", () => {
      expect(GameNameSchema.parse("  Friday Trivia  ")).toBe("Friday Trivia")
      expect(GameNameSchema.parse("A")).toBe("A")
      expect(GameNameSchema.parse("x".repeat(80))).toBe("x".repeat(80))
    })

    it.each([
      { label: "empty string", input: "" },
      { label: "whitespace-only string", input: "   \t\n  " },
      { label: "name exceeding 80 chars", input: "x".repeat(81) },
      { label: "non-string input", input: 123 },
      { label: "undefined", input: undefined },
    ])("rejects $label with INVALID_GAME_NAME", ({ input }) => {
      const result = GameNameSchema.safeParse(input)
      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.issues[0]?.message).toBe(
          ApiErrorCode.INVALID_GAME_NAME
        )
      }
    })
  })

  describe("GameLevelSchema", () => {
    it.each([{ level: 0 }, { level: 1 }, { level: 2 }, { level: 3 }])(
      "accepts valid integer level $level",
      ({ level }) => {
        expect(GameLevelSchema.parse(level)).toBe(level)
      }
    )

    it.each([
      { label: "negative integer", input: -1 },
      { label: "integer above 3", input: 4 },
      { label: "float", input: 2.5 },
      { label: "numeric string", input: "1" },
      { label: "NaN", input: Number.NaN },
      { label: "null", input: null },
    ])("rejects $label with INVALID_LEVEL", ({ input }) => {
      const result = GameLevelSchema.safeParse(input)
      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.issues[0]?.message).toBe(ApiErrorCode.INVALID_LEVEL)
      }
    })
  })

  describe("GamePasswordSchema", () => {
    it("accepts valid passwords and trims surrounding whitespace", () => {
      expect(GamePasswordSchema.parse("  santa  ")).toBe("santa")
      expect(GamePasswordSchema.parse("p")).toBe("p")
      expect(GamePasswordSchema.parse("p".repeat(128))).toBe("p".repeat(128))
    })

    it.each([
      { label: "empty string", input: "" },
      { label: "whitespace-only string", input: "   \t\n  " },
      { label: "password exceeding 128 chars", input: "p".repeat(129) },
      { label: "non-string input", input: 1234 },
      { label: "undefined", input: undefined },
    ])("rejects $label with INVALID_GAME_PASSWORD", ({ input }) => {
      const result = GamePasswordSchema.safeParse(input)
      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.issues[0]?.message).toBe(
          ApiErrorCode.INVALID_GAME_PASSWORD
        )
      }
    })
  })

  describe("GameCreateBodySchema", () => {
    it("parses valid body and trims fields", () => {
      const result = GameCreateBodySchema.safeParse({
        name: "  Pub Quiz  ",
        password: "  rudolph  ",
        bonusCard: "  Gold Crown  ",
        cards: VALID_CARDS,
      })
      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data).toEqual({
          name: "Pub Quiz",
          password: "rudolph",
          bonusCard: "Gold Crown",
          cards: VALID_CARDS,
        })
      }
    })

    it("fails with INVALID_GAME_NAME when name is missing", () => {
      const result = GameCreateBodySchema.safeParse({
        password: "santa",
        bonusCard: "Gold Crown",
        cards: VALID_CARDS,
      })
      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.issues[0]?.message).toBe(
          ApiErrorCode.INVALID_GAME_NAME
        )
      }
    })

    it("fails with INVALID_GAME_PASSWORD when password is missing", () => {
      const result = GameCreateBodySchema.safeParse({
        name: "Pub Quiz",
        bonusCard: "Gold Crown",
        cards: VALID_CARDS,
      })
      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.issues[0]?.message).toBe(
          ApiErrorCode.INVALID_GAME_PASSWORD
        )
      }
    })

    it("fails with INVALID_BONUS_CARD when bonusCard is missing", () => {
      const result = GameCreateBodySchema.safeParse({
        name: "Pub Quiz",
        password: "santa",
        cards: VALID_CARDS,
      })
      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.issues[0]?.message).toBe(
          ApiErrorCode.INVALID_BONUS_CARD
        )
      }
    })

    it("fails with INVALID_GAME_CARDS when cards is missing", () => {
      const result = GameCreateBodySchema.safeParse({
        name: "Pub Quiz",
        password: "santa",
        bonusCard: "Gold Crown",
      })
      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.issues[0]?.message).toBe(
          ApiErrorCode.INVALID_GAME_CARDS
        )
      }
    })
  })
  describe("GameRematchBodySchema", () => {
    describe("when a valid rematch password is submitted", () => {
      it("trims and accepts the password", () => {
        const result = GameRematchBodySchema.safeParse({
          password: "  santa  ",
        })
        expect(result.success).toBe(true)
        if (result.success) {
          expect(result.data).toEqual({ password: "santa" })
        }
      })
    })

    describe("when the rematch password is missing or blank", () => {
      it("rejects missing password", () => {
        const result = GameRematchBodySchema.safeParse({})
        expect(result.success).toBe(false)
        if (!result.success) {
          expect(result.error.issues[0]?.message).toBe(
            ApiErrorCode.INVALID_GAME_PASSWORD
          )
        }
      })

      it("rejects blank password", () => {
        const result = GameRematchBodySchema.safeParse({ password: "   " })
        expect(result.success).toBe(false)
        if (!result.success) {
          expect(result.error.issues[0]?.message).toBe(
            ApiErrorCode.INVALID_GAME_PASSWORD
          )
        }
      })
    })
  })

  describe("GameJoinBodySchema", () => {
    it("parses valid password and trims whitespace", () => {
      const result = GameJoinBodySchema.safeParse({ password: "  santa  " })
      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data).toEqual({ password: "santa" })
      }
    })

    it("rejects missing or empty password with INVALID_GAME_PASSWORD", () => {
      const missing = GameJoinBodySchema.safeParse({})
      expect(missing.success).toBe(false)
      if (!missing.success) {
        expect(missing.error.issues[0]?.message).toBe(
          ApiErrorCode.INVALID_GAME_PASSWORD
        )
      }

      const blank = GameJoinBodySchema.safeParse({ password: "   " })
      expect(blank.success).toBe(false)
      if (!blank.success) {
        expect(blank.error.issues[0]?.message).toBe(
          ApiErrorCode.INVALID_GAME_PASSWORD
        )
      }
    })
  })

  describe("GameUpdateBodySchema", () => {
    describe("when updating valid lobby or game metadata", () => {
      let parsed: unknown

      beforeEach(() => {
        parsed = GameUpdateBodySchema.parse({ level: 3, name: "Championship" })
      })

      it("accepts level and name together", () => {
        expect(parsed).toEqual({ level: 3, name: "Championship" })
      })
    })

    describe("when starting the lobby game", () => {
      let parsed: unknown

      beforeEach(() => {
        parsed = GameUpdateBodySchema.parse({ level: 1, expectedRevision: 7 })
      })

      it("accepts the expected revision", () => {
        expect(parsed).toEqual({ level: 1, expectedRevision: 7 })
      })
    })

    describe("when the body is empty", () => {
      let result: ReturnType<typeof GameUpdateBodySchema.safeParse>

      beforeEach(() => {
        result = GameUpdateBodySchema.safeParse({})
      })

      it("rejects it with INVALID_LEVEL", () => {
        expect(result.success).toBe(false)
        if (!result.success) {
          expect(result.error.issues[0]?.message).toBe(
            ApiErrorCode.INVALID_LEVEL
          )
        }
      })
    })

    const malformedRevisions: Array<{ label: string; value: unknown }> = [
      { label: "missing", value: undefined },
      { label: "zero", value: 0 },
      { label: "negative", value: -1 },
      { label: "fractional", value: 1.5 },
      { label: "numeric string", value: "7" },
      { label: "null", value: null },
      {
        label: "unsafe integer",
        value: Number.MAX_SAFE_INTEGER + 1,
      },
    ]

    for (const { label, value } of malformedRevisions) {
      describe(`when expectedRevision is ${label}`, () => {
        let result: ReturnType<typeof GameUpdateBodySchema.safeParse>

        beforeEach(() => {
          result = GameUpdateBodySchema.safeParse(
            value === undefined
              ? { level: 1 }
              : { level: 1, expectedRevision: value }
          )
        })

        it("rejects it with INVALID_EXPECTED_REVISION", () => {
          expect(result.success).toBe(false)
          if (!result.success) {
            expect(result.error.issues[0]?.message).toBe(
              ApiErrorCode.INVALID_EXPECTED_REVISION
            )
          }
        })
      })
    }

    describe("when level 1 is combined with a name", () => {
      let result: ReturnType<typeof GameUpdateBodySchema.safeParse>

      beforeEach(() => {
        result = GameUpdateBodySchema.safeParse({
          level: 1,
          name: "Championship",
          expectedRevision: 7,
        })
      })

      it("rejects the mixed update", () => {
        expect(result.success).toBe(false)
      })
    })

    describe("when the level is null", () => {
      let result: ReturnType<typeof GameUpdateBodySchema.safeParse>

      beforeEach(() => {
        result = GameUpdateBodySchema.safeParse({ level: null })
      })

      it("rejects it with INVALID_LEVEL", () => {
        expect(result.success).toBe(false)
        if (!result.success) {
          expect(result.error.issues[0]?.message).toBe(
            ApiErrorCode.INVALID_LEVEL
          )
        }
      })
    })

    describe("when the level exceeds the supported range", () => {
      let result: ReturnType<typeof GameUpdateBodySchema.safeParse>

      beforeEach(() => {
        result = GameUpdateBodySchema.safeParse({ level: 9 })
      })

      it("rejects it with INVALID_LEVEL", () => {
        expect(result.success).toBe(false)
        if (!result.success) {
          expect(result.error.issues[0]?.message).toBe(
            ApiErrorCode.INVALID_LEVEL
          )
        }
      })
    })

    describe("when the name is empty", () => {
      let result: ReturnType<typeof GameUpdateBodySchema.safeParse>

      beforeEach(() => {
        result = GameUpdateBodySchema.safeParse({ name: "" })
      })

      it("rejects it with INVALID_GAME_NAME", () => {
        expect(result.success).toBe(false)
        if (!result.success) {
          expect(result.error.issues[0]?.message).toBe(
            ApiErrorCode.INVALID_GAME_NAME
          )
        }
      })
    })
  })

  describe("GameParamsSchema", () => {
    it("validates gameId param", () => {
      expect(GameParamsSchema.parse({ gameId: VALID_GAME_ID })).toEqual({
        gameId: VALID_GAME_ID,
      })

      const invalid = GameParamsSchema.safeParse({ gameId: "bad-id" })
      expect(invalid.success).toBe(false)
      if (!invalid.success) {
        expect(invalid.error.issues[0]?.message).toBe(
          ApiErrorCode.INVALID_GAME_ID
        )
      }
    })
  })

  describe("GameHashSchema", () => {
    it("coerces stringified Redis hash fields including password_hash and bonus_card", () => {
      const parsed = GameHashSchema.parse({
        level: "2",
        revision: "7",
        created_at: "2026-11-12T21:50:00.123Z",
        name: "Friday Trivia",
        password_hash: "0123456789abcdef:fedcba9876543210",
        bonus_card: "Gold Crown",
      })

      expect(parsed).toEqual({
        level: 2,
        revision: 7,
        created_at: "2026-11-12T21:50:00.123Z",
        name: "Friday Trivia",
        password_hash: "0123456789abcdef:fedcba9876543210",
        bonus_card: "Gold Crown",
      })
    })

    it("rejects missing bonus_card, missing password_hash, out-of-range levels, or empty hash data", () => {
      expect(
        GameHashSchema.safeParse({
          level: "2",
          revision: "1",
          created_at: "2026-11-12T21:50:00.123Z",
          name: "Friday Trivia",
          password_hash: "salt:hash",
        }).success
      ).toBe(false)

      expect(
        GameHashSchema.safeParse({
          level: "2",
          revision: "1",
          created_at: "2026-11-12T21:50:00.123Z",
          name: "Friday Trivia",
          bonus_card: "Gold Crown",
        }).success
      ).toBe(false)

      expect(
        GameHashSchema.safeParse({
          level: "7",
          revision: "1",
          created_at: "2026-11-12T21:50:00.123Z",
          name: "Friday Trivia",
          password_hash: "salt:hash",
          bonus_card: "Gold Crown",
        }).success
      ).toBe(false)

      expect(GameHashSchema.safeParse({}).success).toBe(false)
    })
  })

  describe("GameReadResponseSchema", () => {
    const basePayload = {
      game: {
        gameId: VALID_GAME_ID,
        name: "Friday Trivia",
        revision: 3,
        createdAt: "2026-11-12T21:50:00.123Z",
        recipients: ["Alice", "Bob"],
      },
      players: [
        { playerId: VALID_PLAYER_ID, name: "Alice", teamId: VALID_TEAM_ID },
      ],
      lobby: { readinessByPlayerId: { [VALID_PLAYER_ID]: false } },
      levels: {},
      teams: [
        {
          teamId: VALID_TEAM_ID,
          name: "Red Pandas",
          color: "#ef4444",
          score: 10,
        },
      ],
    }

    it("accepts active game snapshots (level < GAME_COMPLETE_LEVEL) without cards or bonusCard", () => {
      const parsed = GameReadResponseSchema.parse({
        ...basePayload,
        game: { ...basePayload.game, currentLevel: GAME_LOBBY_LEVEL },
      })

      expect(parsed).toEqual({
        ...basePayload,
        game: { ...basePayload.game, currentLevel: GAME_LOBBY_LEVEL },
      })
    })

    it("accepts completed game snapshots at GAME_COMPLETE_LEVEL with bonusCard and cards", () => {
      const completed = {
        ...basePayload,
        game: {
          ...basePayload.game,
          currentLevel: GAME_COMPLETE_LEVEL,
          completion: {
            bonusCard: "Gold Crown",
            cards: VALID_CARDS,
            teamStandings: [
              {
                teamId: VALID_TEAM_ID,
                name: "Red Pandas",
                color: "#ef4444",
                score: 10,
                rank: 1,
                isWinner: true,
              },
            ],
            bonusCardWinner: { teamIds: [VALID_TEAM_ID] },
          },
        },
        levels: {
          1: {
            roundStatus: "level_complete",
            roundStartedAt: "2026-12-12T21:00:00.000Z",
            roundEndsAt: "2026-12-12T21:02:00.000Z",
            completedAt: "2026-12-12T21:02:00.000Z",
            readinessByPlayerId: { [VALID_PLAYER_ID]: false },
            players: {
              [VALID_PLAYER_ID]: {
                activeLyric: null,
                passedQueue: [],
                answeredLyricIds: [],
              },
            },
            passedLyricsByTeamId: { [VALID_TEAM_ID]: [] },
            passedAnyByTeamId: { [VALID_TEAM_ID]: false },
            completionBonusAwardedByTeamId: { [VALID_TEAM_ID]: false },
          },
          2: {
            roundStatus: "level_complete",
            roundStartedAt: "2026-12-13T21:00:00.000Z",
            roundEndsAt: "2026-12-13T21:02:00.000Z",
            completedAt: "2026-12-13T21:02:00.000Z",
            readinessByPlayerId: { [VALID_PLAYER_ID]: false },
            teamsById: {
              [VALID_TEAM_ID]: {
                planterPlayerId: VALID_PLAYER_ID,
                decoratorPlayerId: "b2c3d4e5f6g7h8i9j0k1l2m3",
                levelTwoPoints: 0,
                remainingExpensiveOrnaments: 4,
                lastDropAt: null,
                tree: {
                  positionX: 0,
                  mode: "idle",
                  plantReadyAt: null,
                  stationarySince: null,
                  tackledUntil: null,
                  lastMovedAt: null,
                  lastUpdatedAt: null,
                },
                dog: {
                  status: "hidden",
                  positionX: 100,
                  spawnedAt: null,
                  lastUpdatedAt: null,
                },
                hungOrnaments: [],
                activeDrops: [],
              },
            },
          },
        },
      }

      expect(GameReadResponseSchema.parse(completed)).toEqual(completed)
    })

    it("rejects incorrect ranks in completed standings", () => {
      const secondTeamId = "b2c3d4e5f6g7h8i9j0k1l2m3"
      const completed = {
        ...basePayload,
        teams: [
          ...basePayload.teams,
          {
            teamId: secondTeamId,
            name: "Blue Pandas",
            color: "#3b82f6",
            score: 5,
          },
        ],
        game: {
          ...basePayload.game,
          currentLevel: GAME_COMPLETE_LEVEL,
          completion: {
            bonusCard: "Gold Crown",
            cards: VALID_CARDS,
            teamStandings: [
              {
                teamId: VALID_TEAM_ID,
                name: "Red Pandas",
                color: "#ef4444",
                score: 10,
                rank: 1,
                isWinner: true,
              },
              {
                teamId: secondTeamId,
                name: "Blue Pandas",
                color: "#3b82f6",
                score: 5,
                rank: 99,
                isWinner: false,
              },
            ],
            bonusCardWinner: { teamIds: [VALID_TEAM_ID] },
          },
        },
        levels: {
          1: {
            roundStatus: "level_complete",
            roundStartedAt: "2026-12-12T21:00:00.000Z",
            roundEndsAt: "2026-12-12T21:02:00.000Z",
            completedAt: "2026-12-12T21:02:00.000Z",
            readinessByPlayerId: { [VALID_PLAYER_ID]: false },
            players: {
              [VALID_PLAYER_ID]: {
                activeLyric: null,
                passedQueue: [],
                answeredLyricIds: [],
              },
            },
            passedLyricsByTeamId: {
              [VALID_TEAM_ID]: [],
              [secondTeamId]: [],
            },
            passedAnyByTeamId: {
              [VALID_TEAM_ID]: false,
              [secondTeamId]: false,
            },
            completionBonusAwardedByTeamId: {
              [VALID_TEAM_ID]: false,
              [secondTeamId]: false,
            },
          },
          2: {
            roundStatus: "level_complete",
            roundStartedAt: "2026-12-13T21:00:00.000Z",
            roundEndsAt: "2026-12-13T21:02:00.000Z",
            completedAt: "2026-12-13T21:02:00.000Z",
            readinessByPlayerId: { [VALID_PLAYER_ID]: false },
            teamsById: {
              [VALID_TEAM_ID]: {
                planterPlayerId: VALID_PLAYER_ID,
                decoratorPlayerId: null,
                levelTwoPoints: 0,
                remainingExpensiveOrnaments: 4,
                lastDropAt: null,
                tree: {
                  positionX: 0,
                  mode: "idle",
                  plantReadyAt: null,
                  stationarySince: null,
                  tackledUntil: null,
                  lastMovedAt: null,
                  lastUpdatedAt: null,
                },
                dog: {
                  status: "hidden",
                  positionX: 100,
                  spawnedAt: null,
                  lastUpdatedAt: null,
                },
                hungOrnaments: [],
                activeDrops: [],
              },
              [secondTeamId]: {
                planterPlayerId: null,
                decoratorPlayerId: null,
                levelTwoPoints: 0,
                remainingExpensiveOrnaments: 4,
                lastDropAt: null,
                tree: {
                  positionX: 0,
                  mode: "idle",
                  plantReadyAt: null,
                  stationarySince: null,
                  tackledUntil: null,
                  lastMovedAt: null,
                  lastUpdatedAt: null,
                },
                dog: {
                  status: "hidden",
                  positionX: 100,
                  spawnedAt: null,
                  lastUpdatedAt: null,
                },
                hungOrnaments: [],
                activeDrops: [],
              },
            },
          },
        },
      }

      expect(GameReadResponseSchema.safeParse(completed).success).toBe(false)
    })

    it("rejects completed level snapshots missing bonusCard or cards, and rejects out-of-range levels", () => {
      expect(
        GameReadResponseSchema.safeParse({
          ...basePayload,
          game: { ...basePayload.game, currentLevel: GAME_COMPLETE_LEVEL },
        }).success
      ).toBe(false)

      expect(
        GameReadResponseSchema.safeParse({
          ...basePayload,
          game: { ...basePayload.game, currentLevel: -1 },
        }).success
      ).toBe(false)

      expect(
        GameReadResponseSchema.safeParse({
          ...basePayload,
          game: {
            ...basePayload.game,
            currentLevel: GAME_COMPLETE_LEVEL + 1,
          },
        }).success
      ).toBe(false)
    })

    it("rejects readiness maps that do not exactly match the player list", () => {
      expect(
        GameReadResponseSchema.safeParse({
          ...basePayload,
          game: { ...basePayload.game, currentLevel: GAME_LOBBY_LEVEL },
          lobby: { readinessByPlayerId: {} },
        }).success
      ).toBe(false)
    })

    describe("when Level One state is present", () => {
      let parsed: unknown

      beforeEach(() => {
        parsed = GameReadResponseSchema.parse({
          ...basePayload,
          game: { ...basePayload.game, currentLevel: 1 },
          levels: {
            1: {
              roundStatus: "level_instructions",
              roundStartedAt: null,
              roundEndsAt: null,
              readinessByPlayerId: { [VALID_PLAYER_ID]: false },
              players: {
                [VALID_PLAYER_ID]: {
                  activeLyric: null,
                  passedQueue: [],
                  answeredLyricIds: [],
                },
              },
              passedLyricsByTeamId: { [VALID_TEAM_ID]: [] },
              passedAnyByTeamId: { [VALID_TEAM_ID]: false },
              completedAt: null,
              completionBonusAwardedByTeamId: { [VALID_TEAM_ID]: false },
            },
          },
        })
      })

      it("accepts Level One records matching the shared players and teams", () => {
        expect(parsed).toMatchObject({
          levels: {
            1: {
              roundStatus: "level_instructions",
            },
          },
        })
      })
    })

    describe("when Level Two state is present", () => {
      let parsed: unknown

      beforeEach(() => {
        parsed = GameReadResponseSchema.parse({
          ...basePayload,
          game: { ...basePayload.game, currentLevel: 2 },
          levels: {
            2: {
              roundStatus: "level_instructions",
              roundStartedAt: null,
              roundEndsAt: null,
              completedAt: null,
              readinessByPlayerId: { [VALID_PLAYER_ID]: false },
              teamsById: {
                [VALID_TEAM_ID]: {
                  planterPlayerId: VALID_PLAYER_ID,
                  decoratorPlayerId: null,
                  levelTwoPoints: 0,
                  remainingExpensiveOrnaments: 4,
                  lastDropAt: null,
                  tree: {
                    positionX: 0,
                    mode: "idle",
                    plantReadyAt: null,
                    stationarySince: null,
                    tackledUntil: null,
                    lastMovedAt: null,
                    lastUpdatedAt: null,
                  },
                  dog: {
                    status: "hidden",
                    positionX: 100,
                    spawnedAt: null,
                    lastUpdatedAt: null,
                  },
                  hungOrnaments: [],
                  activeDrops: [],
                },
              },
            },
          },
        })
      })

      it("accepts Level Two state in the grouped snapshot", () => {
        expect(parsed).toMatchObject({
          levels: { 2: { roundStatus: "level_instructions" } },
        })
      })
    })

    describe("when Level Two omits readiness for a claimed player", () => {
      let result: ReturnType<typeof GameReadResponseSchema.safeParse>

      beforeEach(() => {
        result = GameReadResponseSchema.safeParse({
          ...basePayload,
          game: { ...basePayload.game, currentLevel: 2 },
          levels: {
            2: {
              roundStatus: "level_instructions",
              roundStartedAt: null,
              roundEndsAt: null,
              completedAt: null,
              readinessByPlayerId: {},
              teamsById: {},
            },
          },
        })
      })

      it("rejects the incomplete Level Two readiness map", () => {
        expect(result.success).toBe(false)
      })
    })

    describe("when Level One omits a claimed player", () => {
      let result: ReturnType<typeof GameReadResponseSchema.safeParse>

      beforeEach(() => {
        result = GameReadResponseSchema.safeParse({
          ...basePayload,
          game: { ...basePayload.game, currentLevel: 1 },
          levels: {
            1: {
              roundStatus: "level_instructions",
              roundStartedAt: null,
              roundEndsAt: null,
              readinessByPlayerId: {},
              players: {},
              passedLyricsByTeamId: { [VALID_TEAM_ID]: [] },
              passedAnyByTeamId: { [VALID_TEAM_ID]: false },
              completedAt: null,
              completionBonusAwardedByTeamId: { [VALID_TEAM_ID]: false },
            },
          },
        })
      })

      it("rejects the incomplete Level One player map", () => {
        expect(result.success).toBe(false)
      })
    })

    it("rejects players referencing unknown teams", () => {
      expect(
        GameReadResponseSchema.safeParse({
          ...basePayload,
          game: { ...basePayload.game, currentLevel: GAME_LOBBY_LEVEL },
          players: [
            { playerId: VALID_PLAYER_ID, name: "Alice", teamId: "unknown" },
          ],
        }).success
      ).toBe(false)
    })
  })
})
