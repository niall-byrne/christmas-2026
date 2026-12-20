// @vitest-environment node

import { describe, expect, it, vi, beforeEach, afterEach } from "vitest"
import {
  GAME_COMPLETE_LEVEL,
  GAME_LOBBY_LEVEL,
} from "@/contracts/game/api/data/game"
import {
  InvalidGameStateReason,
  InvalidGameStateError,
} from "@/game/api/error/state"
import { GameState } from "@/game/api/redis/state"
import { RedisClient } from "@/redis/api/client"
import { GAME_SCRIPT_RESULT } from "@/game/api/redis/scripts/resultCodes"

type RedisStateClient = Pick<ReturnType<typeof RedisClient.getClient>, "eval">

type RedisHash = Record<string, string>
type SnapshotPlayerFixture = {
  playerId: string
  hash: RedisHash
  teamId?: string
}
type SnapshotTeamFixture = {
  teamId: string
  hash: RedisHash
  players?: SnapshotPlayerFixture[]
}

function hashEntries(hash: RedisHash): string[] {
  return Object.entries(hash).flatMap(([key, value]) => [key, value])
}

function successSnapshot({
  game,
  cards = {},
  teams = [],
  unassignedPlayers = [],
  registeredPlayerIds,
  levelOne,
  levelTwo,
}: {
  game: RedisHash
  cards?: RedisHash
  teams?: SnapshotTeamFixture[]
  unassignedPlayers?: SnapshotPlayerFixture[]
  registeredPlayerIds?: string[]
  levelOne?: unknown[]
  levelTwo?: unknown[]
}) {
  const allRegisteredPlayerIds = registeredPlayerIds ?? [
    ...teams.flatMap(({ players = [] }) =>
      players.map(({ playerId }) => playerId)
    ),
    ...unassignedPlayers.map(({ playerId }) => playerId),
  ]

  const automaticLevelOne =
    Number(game.level ?? 0) >= 1
      ? [
          "1",
          hashEntries({
            roundStatus: "level_complete",
            roundStartedAt: "2026-12-12T19:00:00.000Z",
            roundEndsAt: "2026-12-12T19:02:00.000Z",
            completedAt: "2026-12-12T19:02:00.000Z",
            ...Object.fromEntries(
              teams.flatMap(({ teamId }) => [
                [`passedAny:${teamId}`, "false"],
                [`completionBonus:${teamId}`, "false"],
              ])
            ),
          }),
          allRegisteredPlayerIds.map((playerId) => [playerId, [], [], []]),
          allRegisteredPlayerIds.map((playerId) => [playerId, "0"]),
          teams.map(({ teamId }) => [teamId, []]),
        ]
      : ["0"]

  const automaticLevelTwo =
    Number(game.level ?? 0) >= 2
      ? [
          "1",
          hashEntries({
            roundStatus: "level_complete",
            roundStartedAt: "2026-12-13T21:00:00.000Z",
            roundEndsAt: "2026-12-13T21:02:00.000Z",
            completedAt: "2026-12-13T21:02:00.000Z",
          }),
          allRegisteredPlayerIds.map((playerId) => [playerId, "0"]),
          teams.map(({ teamId, players = [] }) => [
            teamId,
            hashEntries({
              planterPlayerId: players[0]?.playerId ?? "",
              decoratorPlayerId: players[1]?.playerId ?? "",
              levelTwoPoints: "0",
              remainingExpensiveOrnaments: "4",
              lastDropAt: "",
              treePositionX: "0",
              treeMode: "idle",
              treePlantReadyAt: "",
              treeStationarySince: "",
              treeTackledUntil: "",
              treeLastMovedAt: "",
              treeLastUpdatedAt: "",
              dogStatus: "hidden",
              dogPositionX: "100",
              dogSpawnedAt: "",
              dogLastUpdatedAt: "",
              hungOrnaments: "[]",
              activeDrops: "[]",
            }),
          ]),
        ]
      : ["0"]

  return [
    GAME_SCRIPT_RESULT.SUCCESS,
    hashEntries(game),
    hashEntries(cards),
    teams.map(({ teamId, hash, players = [] }) => [
      teamId,
      hashEntries(hash),
      players.map(({ playerId, hash: playerHash, teamId: playerTeamId }) => [
        playerId,
        hashEntries({ ...playerHash, team_id: playerTeamId ?? teamId }),
      ]),
    ]),
    unassignedPlayers.map(({ playerId, hash }) => [
      playerId,
      hashEntries(hash),
    ]),
    allRegisteredPlayerIds,
    levelOne ?? automaticLevelOne,
    levelTwo ?? automaticLevelTwo,
    "0",
  ]
}

function mockRedisClient(snapshot: unknown = [GAME_SCRIPT_RESULT.NOT_FOUND]) {
  const client = {
    eval: vi.fn().mockResolvedValue(snapshot),
  } as unknown as RedisStateClient
  vi.spyOn(RedisClient, "getClient").mockReturnValue(
    client as unknown as ReturnType<typeof RedisClient.getClient>
  )
  return client
}

function readCompletedGameWithCards(gameId: string, cards: RedisHash) {
  mockRedisClient(
    successSnapshot({
      game: {
        level: String(GAME_COMPLETE_LEVEL),
        revision: "9",
        created_at: "2026-11-14T00:00:00.000Z",
        name: "Completed Game",
        bonus_card: "Ruby Crown",
      },
      cards,
    })
  )
  return new GameState(gameId).read()
}

describe("GameState", () => {
  const TEST_FIXTURES = {
    gameId: "a1b2c3d4e5f6g7h8i9j0k1l2",
    teamIds: {
      alpha: "a9b8c7d6e5f4g3h2i1j0k9l8",
      zulu: "z9y8x7w6v5u4t3s2r1q0p9o8",
    },
    playerIds: {
      alice: "a1b2c3d4e5f6g7h8i9j0k1l2",
      bob: "b1c2d3e4f5g6h7i8j9k0l1m2",
    },
    createdAt: "2026-11-14T00:00:00.000Z",
  } as const

  const gameKey = `game:${TEST_FIXTURES.gameId}`
  const cardsKey = `${gameKey}:cards`
  const teamsKey = `${gameKey}:teams`
  const gamePlayersKey = `${gameKey}:players`
  beforeEach(() => {
    vi.stubGlobal("redisClient", undefined)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  describe("when read is called", () => {
    describe("when the game root hash does not exist", () => {
      let state: Promise<Awaited<ReturnType<GameState["read"]>>>
      let client: RedisStateClient

      beforeEach(() => {
        client = mockRedisClient()
        state = new GameState(TEST_FIXTURES.gameId).read()
      })

      it("returns null from one atomic Redis snapshot read", async () => {
        await expect(state).resolves.toBeNull()
        expect(client.eval).toHaveBeenCalledExactlyOnceWith(
          expect.any(String),
          4,
          gameKey,
          cardsKey,
          teamsKey,
          gamePlayersKey
        )
      })
    })

    describe("when Redis data does not satisfy the game schema", () => {
      let state: Promise<Awaited<ReturnType<GameState["read"]>>>

      beforeEach(() => {
        mockRedisClient(
          successSnapshot({
            game: {
              level: "invalid",
              revision: "1",
              created_at: TEST_FIXTURES.createdAt,
              name: "Holiday Game",
            },
          })
        )
        state = new GameState(TEST_FIXTURES.gameId).read()
      })

      it("throws InvalidGameStateError with a validation message", async () => {
        await expect(state).rejects.toThrow(InvalidGameStateError)
        await expect(state).rejects.toThrow("Game state validation failed:")
      })
    })

    describe("when the game revision is missing", () => {
      let state: Promise<Awaited<ReturnType<GameState["read"]>>>

      beforeEach(() => {
        mockRedisClient(
          successSnapshot({
            game: {
              level: String(GAME_LOBBY_LEVEL),
              created_at: TEST_FIXTURES.createdAt,
              name: "Holiday Game",
            },
          })
        )
        state = new GameState(TEST_FIXTURES.gameId).read()
      })

      it("throws InvalidGameStateError instead of accepting revision zero", async () => {
        await expect(state).rejects.toThrow(InvalidGameStateError)
      })
    })

    describe("when the game is active", () => {
      let state: Awaited<ReturnType<GameState["read"]>>

      beforeEach(async () => {
        mockRedisClient(
          successSnapshot({
            game: {
              level: String(GAME_LOBBY_LEVEL),
              revision: "7",
              created_at: TEST_FIXTURES.createdAt,
              name: "Holiday Game",
              password_hash: "secret-hash",
              bonus_card: "Hidden Crown",
            },
            cards: {
              zoe: JSON.stringify({
                recipient: " Zoe ",
                identifier: "Hidden Card",
              }),
              bob: JSON.stringify({
                recipient: "Bob",
                identifier: "Hidden Card",
              }),
              alice: JSON.stringify({
                recipient: "Alice",
                identifier: "Hidden Card",
              }),
            },
            teams: [
              {
                teamId: TEST_FIXTURES.teamIds.zulu,
                hash: {
                  name: "Zulu Team",
                  color: "#112233",
                  score: "12",
                },
                players: [
                  {
                    playerId: TEST_FIXTURES.playerIds.bob,
                    hash: { name: "Bob", ready: "0" },
                  },
                  {
                    playerId: TEST_FIXTURES.playerIds.alice,
                    hash: { name: "Alice", ready: "1" },
                  },
                ],
              },
              {
                teamId: TEST_FIXTURES.teamIds.alpha,
                hash: {
                  name: "Alpha Team",
                  color: "#AABBCC",
                  score: "3",
                },
              },
            ],
          })
        )
        state = await new GameState(TEST_FIXTURES.gameId).read()
      })

      it("returns the canonical active-game snapshot", () => {
        expect(state).toEqual({
          game: {
            gameId: TEST_FIXTURES.gameId,
            name: "Holiday Game",
            currentLevel: GAME_LOBBY_LEVEL,
            revision: 7,
            createdAt: TEST_FIXTURES.createdAt,
            recipients: ["Alice", "Bob", "Zoe"],
          },
          teams: [
            {
              teamId: TEST_FIXTURES.teamIds.alpha,
              name: "Alpha Team",
              color: "#aabbcc",
              score: 3,
            },
            {
              teamId: TEST_FIXTURES.teamIds.zulu,
              name: "Zulu Team",
              color: "#112233",
              score: 12,
            },
          ],
          players: [
            {
              playerId: TEST_FIXTURES.playerIds.alice,
              name: "Alice",
              teamId: TEST_FIXTURES.teamIds.zulu,
            },
            {
              playerId: TEST_FIXTURES.playerIds.bob,
              name: "Bob",
              teamId: TEST_FIXTURES.teamIds.zulu,
            },
          ],
          lobby: {
            readinessByPlayerId: {
              [TEST_FIXTURES.playerIds.alice]: true,
              [TEST_FIXTURES.playerIds.bob]: false,
            },
          },
          levels: {},
        })
      })
    })

    describe("when Level One is active", () => {
      let state: Awaited<ReturnType<GameState["read"]>>

      beforeEach(async () => {
        const client = {
          eval: vi.fn().mockResolvedValue(
            successSnapshot({
              game: {
                level: "1",
                revision: "8",
                created_at: TEST_FIXTURES.createdAt,
                name: "Holiday Game",
                password_hash: "secret-hash",
                bonus_card: "Hidden Crown",
              },
              teams: [
                {
                  teamId: TEST_FIXTURES.teamIds.alpha,
                  hash: { name: "Alpha", color: "#112233", score: "150" },
                  players: [
                    {
                      playerId: TEST_FIXTURES.playerIds.alice,
                      hash: { name: "Alice", ready: "1" },
                    },
                    {
                      playerId: TEST_FIXTURES.playerIds.bob,
                      hash: { name: "Bob", ready: "1" },
                    },
                  ],
                },
              ],
              levelOne: [
                "1",
                hashEntries({
                  roundStatus: "level_in_progress",
                  roundStartedAt: "2026-12-12T19:00:00.000Z",
                  roundEndsAt: "2026-12-12T19:02:00.000Z",
                  completedAt: "",
                  [`passedAny:${TEST_FIXTURES.teamIds.alpha}`]: "false",
                  [`completionBonus:${TEST_FIXTURES.teamIds.alpha}`]: "false",
                }),
                [
                  [TEST_FIXTURES.playerIds.alice, [], [], ["carol_01"]],
                  [TEST_FIXTURES.playerIds.bob, [], [], []],
                ],
                [
                  [TEST_FIXTURES.playerIds.alice, "0"],
                  [TEST_FIXTURES.playerIds.bob, "0"],
                ],
                [[TEST_FIXTURES.teamIds.alpha, []]],
              ],
            })
          ),
        }
        vi.spyOn(RedisClient, "getClient").mockReturnValue(
          client as unknown as ReturnType<typeof RedisClient.getClient>
        )
        state = await new GameState(TEST_FIXTURES.gameId).read()
      })

      it("projects per-player Level One state into the grouped snapshot", () => {
        expect(state).toMatchObject({
          levels: {
            1: {
              roundStatus: "level_in_progress",
              readinessByPlayerId: {
                [TEST_FIXTURES.playerIds.alice]: false,
                [TEST_FIXTURES.playerIds.bob]: false,
              },
              players: {
                [TEST_FIXTURES.playerIds.alice]: {
                  activeLyric: null,
                  passedQueue: [],
                  answeredLyricIds: ["carol_01"],
                },
                [TEST_FIXTURES.playerIds.bob]: {
                  activeLyric: null,
                  passedQueue: [],
                  answeredLyricIds: [],
                },
              },
              passedLyricsByTeamId: {
                [TEST_FIXTURES.teamIds.alpha]: [],
              },
              passedAnyByTeamId: {
                [TEST_FIXTURES.teamIds.alpha]: false,
              },
              completionBonusAwardedByTeamId: {
                [TEST_FIXTURES.teamIds.alpha]: false,
              },
            },
          },
        })
      })
    })

    describe("when Level Two is active", () => {
      let state: Awaited<ReturnType<GameState["read"]>>

      beforeEach(async () => {
        mockRedisClient(
          successSnapshot({
            game: {
              level: "2",
              revision: "12",
              created_at: TEST_FIXTURES.createdAt,
              name: "Holiday Game",
            },
            teams: [
              {
                teamId: TEST_FIXTURES.teamIds.alpha,
                hash: { name: "Alpha", color: "#112233", score: "35" },
                players: [
                  {
                    playerId: TEST_FIXTURES.playerIds.alice,
                    hash: { name: "Alice", ready: "1" },
                  },
                  {
                    playerId: TEST_FIXTURES.playerIds.bob,
                    hash: { name: "Bob", ready: "1" },
                  },
                ],
              },
            ],
            levelTwo: [
              "1",
              hashEntries({
                roundStatus: "level_in_progress",
                roundStartedAt: "2026-12-13T21:00:00.000Z",
                roundEndsAt: "2026-12-13T21:02:00.000Z",
                completedAt: "",
              }),
              [
                [TEST_FIXTURES.playerIds.alice, "0"],
                [TEST_FIXTURES.playerIds.bob, "0"],
              ],
              [
                [
                  TEST_FIXTURES.teamIds.alpha,
                  hashEntries({
                    planterPlayerId: TEST_FIXTURES.playerIds.alice,
                    decoratorPlayerId: TEST_FIXTURES.playerIds.bob,
                    levelTwoPoints: "25",
                    remainingExpensiveOrnaments: "3",
                    lastDropAt: "2026-12-13T21:00:30.000Z",
                    treePositionX: "50",
                    treeMode: "planted",
                    treePlantReadyAt: "",
                    treeStationarySince: "2026-12-13T21:00:30.000Z",
                    treeTackledUntil: "",
                    treeLastMovedAt: "",
                    treeLastUpdatedAt: "2026-12-13T21:00:30.000Z",
                    dogStatus: "hidden",
                    dogPositionX: "100",
                    dogSpawnedAt: "",
                    dogLastUpdatedAt: "2026-12-13T21:00:30.000Z",
                    hungOrnaments: JSON.stringify([
                      {
                        id: "hung-1",
                        kind: "expensive",
                        offsetX: 50,
                        offsetY: 0,
                        points: 25,
                        hungAt: "2026-12-13T21:00:30.000Z",
                      },
                    ]),
                    activeDrops: "[]",
                  }),
                ],
              ],
            ],
          })
        )
        state = await new GameState(TEST_FIXTURES.gameId).read()
      })

      it("projects the independent team Level Two snapshot", () => {
        expect(state?.levels).toMatchObject({
          2: {
            roundStatus: "level_in_progress",
            readinessByPlayerId: {
              [TEST_FIXTURES.playerIds.alice]: false,
              [TEST_FIXTURES.playerIds.bob]: false,
            },
            teamsById: {
              [TEST_FIXTURES.teamIds.alpha]: {
                planterPlayerId: TEST_FIXTURES.playerIds.alice,
                decoratorPlayerId: TEST_FIXTURES.playerIds.bob,
                levelTwoPoints: 25,
                remainingExpensiveOrnaments: 3,
                tree: { positionX: 50, mode: "planted" },
                dog: { status: "hidden", positionX: 100 },
                hungOrnaments: [
                  { id: "hung-1", kind: "expensive", points: 25 },
                ],
                activeDrops: [],
              },
            },
          },
        })
      })
    })

    describe("when an instructions-phase Level Two role is outside the team roster", () => {
      it("rejects the malformed snapshot", async () => {
        mockRedisClient(
          successSnapshot({
            game: {
              level: "2",
              revision: "12",
              created_at: TEST_FIXTURES.createdAt,
              name: "Holiday Game",
            },
            teams: [
              {
                teamId: TEST_FIXTURES.teamIds.alpha,
                hash: { name: "Alpha", color: "#112233", score: "0" },
                players: [
                  {
                    playerId: TEST_FIXTURES.playerIds.alice,
                    hash: { name: "Alice", ready: "1" },
                  },
                ],
              },
            ],
            levelTwo: [
              "1",
              hashEntries({
                roundStatus: "level_instructions",
                roundStartedAt: "",
                roundEndsAt: "",
                completedAt: "",
              }),
              [[TEST_FIXTURES.playerIds.alice, "0"]],
              [
                [
                  TEST_FIXTURES.teamIds.alpha,
                  hashEntries({
                    planterPlayerId: TEST_FIXTURES.playerIds.alice,
                    decoratorPlayerId: TEST_FIXTURES.playerIds.bob,
                    levelTwoPoints: "0",
                    remainingExpensiveOrnaments: "4",
                    treePositionX: "0",
                    treeMode: "idle",
                    dogStatus: "hidden",
                    dogPositionX: "100",
                    hungOrnaments: "[]",
                    activeDrops: "[]",
                  }),
                ],
              ],
            ],
          })
        )

        await expect(
          new GameState(TEST_FIXTURES.gameId).read()
        ).rejects.toThrow(InvalidGameStateError)
      })
    })

    describe("when Level Two role IDs do not match the team roster", () => {
      it("rejects the malformed snapshot", async () => {
        mockRedisClient(
          successSnapshot({
            game: {
              level: "2",
              revision: "12",
              created_at: TEST_FIXTURES.createdAt,
              name: "Holiday Game",
            },
            teams: [
              {
                teamId: TEST_FIXTURES.teamIds.alpha,
                hash: { name: "Alpha", color: "#112233", score: "0" },
                players: [
                  {
                    playerId: TEST_FIXTURES.playerIds.alice,
                    hash: { name: "Alice", ready: "1" },
                  },
                ],
              },
            ],
            levelTwo: [
              "1",
              hashEntries({
                roundStatus: "level_in_progress",
                roundStartedAt: "2026-12-13T21:00:00.000Z",
                roundEndsAt: "2026-12-13T21:02:00.000Z",
                completedAt: "",
              }),
              [[TEST_FIXTURES.playerIds.alice, "0"]],
              [
                [
                  TEST_FIXTURES.teamIds.alpha,
                  hashEntries({
                    planterPlayerId: TEST_FIXTURES.playerIds.alice,
                    decoratorPlayerId: TEST_FIXTURES.playerIds.bob,
                    levelTwoPoints: "0",
                    remainingExpensiveOrnaments: "4",
                    treePositionX: "0",
                    treeMode: "idle",
                    dogStatus: "hidden",
                    dogPositionX: "100",
                    hungOrnaments: "[]",
                    activeDrops: "[]",
                  }),
                ],
              ],
            ],
          })
        )

        await expect(
          new GameState(TEST_FIXTURES.gameId).read()
        ).rejects.toThrow(InvalidGameStateError)
      })
    })

    describe("when the Level One readiness projection contains duplicate player rows", () => {
      it("rejects the malformed snapshot", async () => {
        mockRedisClient(
          successSnapshot({
            game: {
              level: "1",
              revision: "2",
              created_at: TEST_FIXTURES.createdAt,
              name: "Level One",
            },
            teams: [
              {
                teamId: TEST_FIXTURES.teamIds.alpha,
                hash: { name: "North", color: "#991b1b", score: "0" },
                players: [
                  {
                    playerId: TEST_FIXTURES.playerIds.alice,
                    hash: { name: "Alice", ready: "1" },
                  },
                ],
              },
            ],
            levelOne: [
              "1",
              hashEntries({
                roundStatus: "level_instructions",
                roundStartedAt: "",
                roundEndsAt: "",
                completedAt: "",
              }),
              [[TEST_FIXTURES.playerIds.alice, [], [], []]],
              [
                [TEST_FIXTURES.playerIds.alice, "0"],
                [TEST_FIXTURES.playerIds.alice, "1"],
              ],
              [[TEST_FIXTURES.teamIds.alpha, []]],
            ],
          })
        )

        await expect(
          new GameState(TEST_FIXTURES.gameId).read()
        ).rejects.toThrow(InvalidGameStateReason.INVALID_REDIS_SNAPSHOT)
      })
    })

    describe("when player registry and team membership disagree", () => {
      it("rejects a registered player missing from team rosters", async () => {
        mockRedisClient(
          successSnapshot({
            game: {
              level: String(GAME_LOBBY_LEVEL),
              revision: "1",
              created_at: TEST_FIXTURES.createdAt,
              name: "Holiday Game",
            },
            registeredPlayerIds: [TEST_FIXTURES.playerIds.alice],
          })
        )

        await expect(
          new GameState(TEST_FIXTURES.gameId).read()
        ).rejects.toThrow(InvalidGameStateReason.INVALID_REDIS_SNAPSHOT)
      })

      it("rejects a roster entry whose player points to another team", async () => {
        mockRedisClient(
          successSnapshot({
            game: {
              level: String(GAME_LOBBY_LEVEL),
              revision: "1",
              created_at: TEST_FIXTURES.createdAt,
              name: "Holiday Game",
            },
            teams: [
              {
                teamId: TEST_FIXTURES.teamIds.alpha,
                hash: {
                  name: "Alpha Team",
                  color: "#aabbcc",
                  score: "0",
                },
                players: [
                  {
                    playerId: TEST_FIXTURES.playerIds.alice,
                    hash: { name: "Alice", ready: "0" },
                    teamId: TEST_FIXTURES.teamIds.zulu,
                  },
                ],
              },
            ],
          })
        )

        await expect(
          new GameState(TEST_FIXTURES.gameId).read()
        ).rejects.toThrow(InvalidGameStateReason.INVALID_REDIS_SNAPSHOT)
      })
    })

    describe("when the game is completed", () => {
      let state: Awaited<ReturnType<GameState["read"]>>

      beforeEach(async () => {
        mockRedisClient(
          successSnapshot({
            game: {
              level: String(GAME_COMPLETE_LEVEL),
              revision: "9",
              created_at: TEST_FIXTURES.createdAt,
              name: "Completed Game",
              bonus_card: "Ruby Crown",
            },
            cards: {
              zoe: JSON.stringify({
                recipient: "Zoe",
                identifier: "Bronze Star",
              }),
              alice: JSON.stringify({
                recipient: "Alice",
                identifier: "Gold Star",
              }),
              bob: JSON.stringify({
                recipient: "Bob",
                identifier: "Silver Star",
              }),
            },
          })
        )
        state = await new GameState(TEST_FIXTURES.gameId).read()
      })

      it("returns the complete snapshot for a completed game", () => {
        expect(state).toEqual({
          game: {
            gameId: TEST_FIXTURES.gameId,
            name: "Completed Game",
            currentLevel: GAME_COMPLETE_LEVEL,
            revision: 9,
            createdAt: TEST_FIXTURES.createdAt,
            recipients: ["Alice", "Bob", "Zoe"],
            completion: {
              bonusCard: "Ruby Crown",
              cards: [
                { recipient: "Alice", identifier: "Gold Star" },
                { recipient: "Bob", identifier: "Silver Star" },
                { recipient: "Zoe", identifier: "Bronze Star" },
              ],
              teamStandings: [],
              bonusCardWinner: { teamIds: [] },
            },
          },
          teams: [],
          players: [],
          lobby: { readinessByPlayerId: {} },
          levels: {
            1: {
              roundStatus: "level_complete",
              roundStartedAt: "2026-12-12T19:00:00.000Z",
              roundEndsAt: "2026-12-12T19:02:00.000Z",
              completedAt: "2026-12-12T19:02:00.000Z",
              players: {},
              readinessByPlayerId: {},
              passedLyricsByTeamId: {},
              passedAnyByTeamId: {},
              completionBonusAwardedByTeamId: {},
            },
            2: {
              roundStatus: "level_complete",
              roundStartedAt: "2026-12-13T21:00:00.000Z",
              roundEndsAt: "2026-12-13T21:02:00.000Z",
              completedAt: "2026-12-13T21:02:00.000Z",
              readinessByPlayerId: {},
              teamsById: {},
            },
          },
        })
      })

      describe("when a completed game's card JSON is malformed", () => {
        let state: Promise<Awaited<ReturnType<GameState["read"]>>>

        beforeEach(() => {
          state = readCompletedGameWithCards(TEST_FIXTURES.gameId, {
            alice: "{invalid-json",
          })
        })

        it("throws InvalidGameStateError instead of omitting the card", async () => {
          await expect(state).rejects.toBeInstanceOf(InvalidGameStateError)
          await expect(state).rejects.toThrow(
            InvalidGameStateReason.INVALID_REDIS_CARD
          )
        })
      })

      describe("when a completed game's card data is missing required fields", () => {
        let state: Promise<Awaited<ReturnType<GameState["read"]>>>

        beforeEach(() => {
          state = readCompletedGameWithCards(TEST_FIXTURES.gameId, {
            alice: JSON.stringify({ recipient: "Alice" }),
          })
        })

        it("throws InvalidGameStateError instead of omitting the card", async () => {
          await expect(state).rejects.toBeInstanceOf(InvalidGameStateError)
          await expect(state).rejects.toThrow(
            InvalidGameStateReason.INVALID_REDIS_CARD
          )
        })
      })
    })
  })
})
