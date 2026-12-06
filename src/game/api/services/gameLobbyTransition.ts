import "server-only"
import type { GameApiRedisClient } from "@/game/api/redis/client"
import type { AuthorizedPlayerSession } from "@/contracts/game/api/auth"
import type { ApiEndpointLogger } from "@/contracts/game/api/logger"
import type { GameApiService } from "@/contracts/game/api"
import { ApiErrorCode } from "@/contracts/game/api/data"
import { Authorization } from "@/game/api/auth"
import { AuthorizationError } from "@/game/api/error/auth"
import { ApiRouteError } from "@/game/api/error/endpoint"
import { redisKeys } from "@/game/api/redis/redisKeys"
import { executeGameScript } from "@/game/api/redis/scripts/execute"
import { gameLobbyTransitionScript } from "@/game/api/redis/scripts/gameLobbyTransition"
import { GameStatePublishService } from "@/game/api/services/gameStatePublish"
import { RedisClient } from "@/redis/api/client"
export interface GameLobbyTransitionInput {
  gameId: string
  expectedRevision: number | undefined
  requestHeaders: Headers
  logger: Pick<ApiEndpointLogger, "warn">
}

export interface GameLobbyTransitionOutput {
  identity: AuthorizedPlayerSession
  game: {
    name: string
    level: number
    createdAt: string
  }
}

export class GameLobbyTransitionService implements GameApiService<
  GameLobbyTransitionInput,
  GameLobbyTransitionOutput
> {
  constructor(
    private readonly client: Pick<
      GameApiRedisClient,
      "eval" | "exists" | "sismember" | "hgetall"
    > = RedisClient.getClient(),
    private readonly publishState = new GameStatePublishService()
  ) {}

  async execute({
    gameId,
    requestHeaders,
    expectedRevision,
    logger,
  }: GameLobbyTransitionInput): Promise<GameLobbyTransitionOutput> {
    if (
      expectedRevision === undefined ||
      !Number.isSafeInteger(expectedRevision) ||
      expectedRevision < 1
    ) {
      throw new ApiRouteError(ApiErrorCode.INVALID_EXPECTED_REVISION, 400)
    }
    const identity = await this.authorizePlayer(requestHeaders, gameId)
    const result = await executeGameScript(
      this.client,
      gameLobbyTransitionScript,
      [
        redisKeys.game(gameId),
        redisKeys.teams(gameId),
        redisKeys.players(gameId),
      ],
      [
        String(expectedRevision),
        redisKeys.teamPrefix(gameId),
        redisKeys.teamPlayersSuffix,
      ]
    )

    await this.publishState.execute({ gameId, logger, result })

    const refreshed = await this.client.hgetall(redisKeys.game(gameId))
    return {
      identity,
      game: {
        name: refreshed.name ?? "",
        level: Number(refreshed.level ?? 0),
        createdAt: refreshed.created_at ?? new Date().toISOString(),
      },
    }
  }

  private async authorizePlayer(requestHeaders: Headers, gameId: string) {
    let identity
    try {
      identity = Authorization.authorizePlayerRequest(
        { headers: requestHeaders },
        gameId
      )
    } catch (error) {
      if (error instanceof AuthorizationError) {
        throw new ApiRouteError(ApiErrorCode.UNAUTHORIZED, 401)
      }
      throw error
    }

    const [playerExists, playerIsClaimed] = await Promise.all([
      this.client.exists(redisKeys.gamePlayer(gameId, identity.playerId)),
      this.client.sismember(redisKeys.players(gameId), identity.playerId),
    ])
    if (playerExists !== 1 || playerIsClaimed !== 1) {
      throw new ApiRouteError(ApiErrorCode.UNAUTHORIZED, 401)
    }
    return identity
  }
}
