import "server-only"
import {
  GAME_COMPLETE_LEVEL,
  type GameReadResponse,
} from "@/contracts/game/api/data/game"
import type { CardState } from "@/contracts/game/api/data/card"
import type { TeamState } from "@/contracts/game/api/data/team"
import type { GamePlayerState } from "@/contracts/game/api/data/player"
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
    if (result[0] !== GAME_SCRIPT_RESULT.SUCCESS || result.length !== 6) {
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
    const snapshot = {
      game,
      teams: this.getTeams(teams),
      players: players.players,
      lobby: { readinessByPlayerId: players.readinessByPlayerId },
      levels: {},
    }

    if (level >= GAME_COMPLETE_LEVEL) {
      return this.validate({
        ...snapshot,
        game: {
          ...game,
          completion: {
            bonusCard: rootHash.bonus_card ?? "",
            cards,
          },
        },
      })
    }

    return this.validate(snapshot)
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
