import "server-only"
import {
  GAME_COMPLETE_LEVEL,
  type GameReadResponse,
} from "@/contracts/game/api/data/game"
import type { CardState } from "@/contracts/game/api/data/card"
import type { TeamState } from "@/contracts/game/api/data/team"
import type { GamePlayerState } from "@/contracts/game/api/data/player"
import type {
  LevelOneActiveLyric,
  LevelOnePlayerState,
  LevelOneSnapshot,
} from "@/contracts/game/api/data/levelOne"
import {
  InvalidGameStateReason,
  InvalidGameStateError,
} from "@/game/api/error/state"
import { redisKeys } from "@/game/api/redis/redisKeys"
import { gameReadSnapshotScript } from "@/game/api/redis/scripts/gameReadSnapshot"
import { GAME_SCRIPT_RESULT } from "@/game/api/redis/scripts/resultCodes"
import { RedisClient } from "@/redis/api/client"
import { GameReadResponseSchema } from "@/schemas/game/api/data/game"

type GameHash = Record<string, string>
type SnapshotUnassignedPlayer = {
  playerId: string
  playerHash: GameHash
}

type SnapshotTeam = {
  teamId: string
  teamHash: GameHash
  players: { playerId: string; playerHash: GameHash }[]
}

export class GameState {
  protected readonly client: ReturnType<typeof RedisClient.getClient>

  constructor(protected readonly gameId: string) {
    this.client = RedisClient.getClient()
  }

  async read(): Promise<GameReadResponse | null> {
    const result = await this.readWithMetadata()
    return result?.snapshot ?? null
  }

  async readWithMetadata(): Promise<{
    snapshot: GameReadResponse
    roundExpired: boolean
  } | null> {
    const result: unknown = await this.client.eval(
      gameReadSnapshotScript,
      4,
      redisKeys.game(this.gameId),
      redisKeys.cards(this.gameId),
      redisKeys.teams(this.gameId),
      redisKeys.players(this.gameId)
    )
    if (!Array.isArray(result) || result.length === 0) {
      throw new InvalidGameStateError(
        InvalidGameStateReason.INVALID_REDIS_SNAPSHOT
      )
    }
    if (result[0] === GAME_SCRIPT_RESULT.NOT_FOUND) {
      return null
    }
    if (
      result[0] !== GAME_SCRIPT_RESULT.SUCCESS ||
      result.length !== 8 ||
      (result[7] !== "0" && result[7] !== "1")
    ) {
      throw new InvalidGameStateError(
        InvalidGameStateReason.INVALID_REDIS_SNAPSHOT
      )
    }

    const rootHash = this.parseHash(result[1])
    const cardsHash = this.parseHash(result[2])
    const teams = this.parseSnapshotTeams(result[3])
    const unassignedPlayers = this.parseSnapshotUnassignedPlayers(result[4])
    const registeredPlayerIds = this.parseSnapshotPlayerIds(result[5])
    const cards = this.getCards(cardsHash)
    const level = Number(rootHash.level ?? 0)
    const players = this.getPlayers(teams, unassignedPlayers)
    this.validatePlayerMembership(players.players, registeredPlayerIds)
    const game = {
      gameId: this.gameId,
      name: rootHash.name ?? "",
      revision: Number(rootHash.revision ?? 0),
      createdAt: rootHash.created_at ?? new Date().toISOString(),
      currentLevel: level,
      recipients: cards.map(({ recipient }) => recipient),
    }
    const snapshot: Record<string, unknown> = {
      game,
      teams: this.getTeams(teams),
      players: players.players,
      lobby: { readinessByPlayerId: players.readinessByPlayerId },
      levels: {},
    }

    const levelOne = this.parseLevelOneSnapshot(
      result[6],
      players.players,
      teams.map(({ teamId }) => teamId)
    )
    if (levelOne) snapshot.levels = { 1: levelOne }
    else if (level === 1) {
      throw new InvalidGameStateError(
        InvalidGameStateReason.INVALID_REDIS_SNAPSHOT
      )
    }

    if (level >= GAME_COMPLETE_LEVEL) {
      return {
        snapshot: this.validate({
          ...snapshot,
          game: {
            ...game,
            completion: {
              bonusCard: rootHash.bonus_card ?? "",
              cards,
            },
          },
        }),
        roundExpired: result[7] === "1",
      }
    }

    return {
      snapshot: this.validate(snapshot),
      roundExpired: result[7] === "1",
    }
  }

  protected parseHash(value: unknown): GameHash {
    if (
      !Array.isArray(value) ||
      value.length % 2 !== 0 ||
      !value.every((item) => typeof item === "string")
    ) {
      throw new InvalidGameStateError(InvalidGameStateReason.INVALID_REDIS_HASH)
    }

    const hash: GameHash = {}
    for (let index = 0; index < value.length; index += 2) {
      const key = value[index]
      const entryValue = value[index + 1]
      if (typeof key !== "string" || typeof entryValue !== "string") {
        throw new InvalidGameStateError(
          InvalidGameStateReason.INVALID_REDIS_HASH
        )
      }
      hash[key] = entryValue
    }
    return hash
  }

  protected parseSnapshotTeams(value: unknown): SnapshotTeam[] {
    if (!Array.isArray(value)) {
      throw new InvalidGameStateError(
        InvalidGameStateReason.INVALID_REDIS_TEAMS
      )
    }

    return value.map((row) => {
      if (
        !Array.isArray(row) ||
        row.length !== 3 ||
        typeof row[0] !== "string" ||
        !Array.isArray(row[2])
      ) {
        throw new InvalidGameStateError(
          InvalidGameStateReason.INVALID_REDIS_TEAM
        )
      }

      return {
        teamId: row[0],
        teamHash: this.parseHash(row[1]),
        players: row[2].map((playerRow) => {
          if (
            !Array.isArray(playerRow) ||
            playerRow.length !== 2 ||
            typeof playerRow[0] !== "string"
          ) {
            throw new InvalidGameStateError(
              InvalidGameStateReason.INVALID_REDIS_PLAYER
            )
          }
          return {
            playerId: playerRow[0],
            playerHash: this.parseHash(playerRow[1]),
          }
        }),
      }
    })
  }

  protected parseSnapshotUnassignedPlayers(
    value: unknown
  ): SnapshotUnassignedPlayer[] {
    if (!Array.isArray(value)) {
      throw new InvalidGameStateError(
        InvalidGameStateReason.INVALID_REDIS_UNASSIGNED_PLAYERS
      )
    }

    return value.map((row) => {
      if (
        !Array.isArray(row) ||
        row.length !== 2 ||
        typeof row[0] !== "string"
      ) {
        throw new InvalidGameStateError(
          InvalidGameStateReason.INVALID_REDIS_PLAYER
        )
      }
      return {
        playerId: row[0],
        playerHash: this.parseHash(row[1]),
      }
    })
  }

  protected parseSnapshotPlayerIds(value: unknown): string[] {
    if (
      !Array.isArray(value) ||
      !value.every((playerId) => typeof playerId === "string")
    ) {
      throw new InvalidGameStateError(
        InvalidGameStateReason.INVALID_REDIS_SNAPSHOT
      )
    }

    return value
  }

  protected getCards(cardsHash: GameHash): CardState[] {
    return Object.values(cardsHash)
      .map((raw) => {
        let parsed: unknown
        try {
          parsed = JSON.parse(raw)
        } catch {
          throw new InvalidGameStateError(
            InvalidGameStateReason.INVALID_REDIS_CARD
          )
        }
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          throw new InvalidGameStateError(
            InvalidGameStateReason.INVALID_REDIS_CARD
          )
        }
        const card = parsed as Record<string, unknown>
        if (
          typeof card.recipient !== "string" ||
          typeof card.identifier !== "string" ||
          !card.recipient.trim() ||
          !card.identifier.trim()
        ) {
          throw new InvalidGameStateError(
            InvalidGameStateReason.INVALID_REDIS_CARD
          )
        }
        return {
          recipient: card.recipient.trim(),
          identifier: card.identifier.trim(),
        }
      })
      .sort((left, right) => left.recipient.localeCompare(right.recipient))
  }

  protected getTeams(teams: SnapshotTeam[]): TeamState[] {
    return teams
      .sort((left, right) => left.teamId.localeCompare(right.teamId))
      .map(({ teamId, teamHash }) => ({
        teamId,
        name: teamHash.name ?? "",
        color: (teamHash.color ?? "#000000").toLowerCase(),
        score: Number(teamHash.score ?? 0),
      }))
  }

  protected getPlayers(
    teams: SnapshotTeam[],
    unassignedPlayers: SnapshotUnassignedPlayer[]
  ): {
    players: GamePlayerState[]
    readinessByPlayerId: Record<string, boolean>
  } {
    const players: GamePlayerState[] = []
    const readinessByPlayerId: Record<string, boolean> = {}

    for (const team of teams) {
      for (const { playerId, playerHash } of team.players) {
        if (playerHash.team_id !== team.teamId) {
          throw new InvalidGameStateError(
            InvalidGameStateReason.INVALID_REDIS_SNAPSHOT
          )
        }
        players.push({
          playerId,
          name: playerHash.name ?? "",
          teamId: team.teamId,
        })
        readinessByPlayerId[playerId] = String(playerHash.ready ?? "0") === "1"
      }
    }

    for (const { playerId, playerHash } of unassignedPlayers) {
      players.push({
        playerId,
        name: playerHash.name ?? "",
        teamId: null,
      })
      readinessByPlayerId[playerId] = false
    }

    players.sort((left, right) => left.playerId.localeCompare(right.playerId))
    return { players, readinessByPlayerId }
  }

  protected validatePlayerMembership(
    players: GamePlayerState[],
    registeredPlayerIds: string[]
  ) {
    const projectedPlayerIds = new Set(players.map(({ playerId }) => playerId))
    const registryPlayerIds = new Set(registeredPlayerIds)
    if (
      projectedPlayerIds.size !== players.length ||
      registryPlayerIds.size !== registeredPlayerIds.length ||
      projectedPlayerIds.size !== registryPlayerIds.size ||
      [...registryPlayerIds].some(
        (playerId) => !projectedPlayerIds.has(playerId)
      )
    ) {
      throw new InvalidGameStateError(
        InvalidGameStateReason.INVALID_REDIS_SNAPSHOT
      )
    }
  }

  protected parseLevelOneSnapshot(
    value: unknown,
    players: GamePlayerState[],
    teamIds: string[]
  ): LevelOneSnapshot | null {
    if (!Array.isArray(value) || (value[0] !== "0" && value[0] !== "1")) {
      throw new InvalidGameStateError(
        InvalidGameStateReason.INVALID_REDIS_SNAPSHOT
      )
    }
    if (value[0] === "0") {
      if (value.length !== 1) {
        throw new InvalidGameStateError(
          InvalidGameStateReason.INVALID_REDIS_SNAPSHOT
        )
      }
      return null
    }
    if (
      value.length !== 5 ||
      !Array.isArray(value[2]) ||
      !Array.isArray(value[3]) ||
      !Array.isArray(value[4])
    ) {
      throw new InvalidGameStateError(
        InvalidGameStateReason.INVALID_REDIS_SNAPSHOT
      )
    }

    const levelHash = this.parseHash(value[1])
    const levelPlayers: Record<string, LevelOnePlayerState> = {}
    for (const row of value[2]) {
      if (
        !Array.isArray(row) ||
        row.length !== 4 ||
        typeof row[0] !== "string" ||
        !Array.isArray(row[2]) ||
        !Array.isArray(row[3]) ||
        !row[2].every((item) => typeof item === "string") ||
        !row[3].every((item) => typeof item === "string")
      ) {
        throw new InvalidGameStateError(
          InvalidGameStateReason.INVALID_REDIS_SNAPSHOT
        )
      }
      const activeHash = this.parseHash(row[1])
      let activeLyric: LevelOneActiveLyric | null = null
      if (Object.keys(activeHash).length > 0) {
        if (
          !activeHash.id ||
          !activeHash.title ||
          !activeHash.prompt ||
          !activeHash.drawnAt
        ) {
          throw new InvalidGameStateError(
            InvalidGameStateReason.INVALID_REDIS_SNAPSHOT
          )
        }
        activeLyric = {
          id: activeHash.id,
          title: activeHash.title,
          prompt: activeHash.prompt,
          drawnAt: activeHash.drawnAt,
        }
      }
      levelPlayers[row[0]] = {
        activeLyric,
        passedQueue: [...row[2]],
        answeredLyricIds: [...row[3]].sort((left, right) =>
          left.localeCompare(right)
        ),
      }
    }

    const readinessByPlayerId: Record<string, boolean> = {}
    for (const row of value[3]) {
      if (
        !Array.isArray(row) ||
        row.length !== 2 ||
        typeof row[0] !== "string" ||
        (row[1] !== "0" && row[1] !== "1")
      ) {
        throw new InvalidGameStateError(
          InvalidGameStateReason.INVALID_REDIS_SNAPSHOT
        )
      }
      if (Object.hasOwn(readinessByPlayerId, row[0])) {
        throw new InvalidGameStateError(
          InvalidGameStateReason.INVALID_REDIS_SNAPSHOT
        )
      }
      readinessByPlayerId[row[0]] = row[1] === "1"
    }

    const passedLyricsByTeamId: Record<string, string[]> = {}
    for (const row of value[4]) {
      if (
        !Array.isArray(row) ||
        row.length !== 2 ||
        typeof row[0] !== "string" ||
        !Array.isArray(row[1]) ||
        !row[1].every((item) => typeof item === "string")
      ) {
        throw new InvalidGameStateError(
          InvalidGameStateReason.INVALID_REDIS_SNAPSHOT
        )
      }
      passedLyricsByTeamId[row[0]] = [...row[1]].sort((left, right) =>
        left.localeCompare(right)
      )
    }

    const expectedPlayerIds = players.map(({ playerId }) => playerId).sort()
    const actualPlayerIds = Object.keys(levelPlayers).sort()
    if (expectedPlayerIds.join("\0") !== actualPlayerIds.join("\0")) {
      throw new InvalidGameStateError(
        InvalidGameStateReason.INVALID_REDIS_SNAPSHOT
      )
    }
    const readinessIds = Object.keys(readinessByPlayerId).sort()
    if (expectedPlayerIds.join("\0") !== readinessIds.join("\0")) {
      throw new InvalidGameStateError(
        InvalidGameStateReason.INVALID_REDIS_SNAPSHOT
      )
    }
    for (const teamId of teamIds) {
      if (!Object.hasOwn(passedLyricsByTeamId, teamId)) {
        passedLyricsByTeamId[teamId] = []
      }
    }
    if (Object.keys(passedLyricsByTeamId).length !== teamIds.length) {
      throw new InvalidGameStateError(
        InvalidGameStateReason.INVALID_REDIS_SNAPSHOT
      )
    }

    const roundStatus = levelHash.roundStatus
    if (
      roundStatus !== "level_instructions" &&
      roundStatus !== "level_countdown" &&
      Object.values(readinessByPlayerId).some((ready) => ready)
    ) {
      throw new InvalidGameStateError(
        InvalidGameStateReason.INVALID_REDIS_SNAPSHOT
      )
    }
    const passedAnyByTeamId: Record<string, boolean> = {}
    const completionBonusAwardedByTeamId: Record<string, boolean> = {}
    for (const teamId of teamIds) {
      const passedAny = levelHash[`passedAny:${teamId}`]
      const bonusAwarded = levelHash[`completionBonus:${teamId}`]
      if (roundStatus === "level_instructions") {
        if (
          (passedAny !== undefined &&
            passedAny !== "true" &&
            passedAny !== "false") ||
          (bonusAwarded !== undefined &&
            bonusAwarded !== "true" &&
            bonusAwarded !== "false")
        ) {
          throw new InvalidGameStateError(
            InvalidGameStateReason.INVALID_REDIS_SNAPSHOT
          )
        }
      } else if (
        (passedAny !== "true" && passedAny !== "false") ||
        (bonusAwarded !== "true" && bonusAwarded !== "false")
      ) {
        throw new InvalidGameStateError(
          InvalidGameStateReason.INVALID_REDIS_SNAPSHOT
        )
      }
      passedAnyByTeamId[teamId] = passedAny === "true"
      completionBonusAwardedByTeamId[teamId] = bonusAwarded === "true"
    }

    return {
      roundStatus: roundStatus as LevelOneSnapshot["roundStatus"],
      roundStartedAt: levelHash.roundStartedAt || null,
      roundEndsAt: levelHash.roundEndsAt || null,
      players: levelPlayers,
      readinessByPlayerId,
      passedLyricsByTeamId,
      passedAnyByTeamId,
      completedAt: levelHash.completedAt || null,
      completionBonusAwardedByTeamId,
    }
  }

  protected validate(state: Record<string, unknown>): GameReadResponse {
    const parsed = GameReadResponseSchema.safeParse(state)
    if (!parsed.success) {
      throw new InvalidGameStateError(
        parsed.error.issues[0]?.message ??
          InvalidGameStateReason.INVALID_GAME_DATA
      )
    }
    return parsed.data
  }
}
