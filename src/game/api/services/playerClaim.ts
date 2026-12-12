import "server-only"
import type { GameApiRedisClient } from "@/game/api/redis/client"
import type { ApiEndpointLogger } from "@/contracts/game/api/logger"
import type { GameApiService } from "@/contracts/game/api"
import type {
  PlayerClaimRequest,
  PlayerClaimResponse,
} from "@/contracts/game/api/data"
import { Authorization } from "@/game/api/auth"
import { AuthorizationError } from "@/game/api/error/auth"
import { ApiErrorCode } from "@/contracts/game/api/data"
import { ApiRouteError } from "@/game/api/error/endpoint"
import { GameScriptContractErrorCode } from "@/contracts/game/api/data/gameScript"
import { GameScriptContractError } from "@/game/api/redis/scripts/errors/gameScriptContract"
import { gameIds } from "@/game/api/services/ids"
import { redisKeys } from "@/game/api/redis/redisKeys"
import { redisLookupKey } from "@/game/api/redis/redisLookupKey"
import { playerClaimScript } from "@/game/api/redis/scripts/playerClaim"
import { executeGameScript } from "@/game/api/redis/scripts/execute"
import { RedisClient } from "@/redis/api/client"
import { GameStatePublishService } from "@/game/api/services/gameStatePublish"

export interface PlayerClaimInput extends PlayerClaimRequest {
  gameId: string
  requestHeaders: Headers
  logger: Pick<ApiEndpointLogger, "warn">
}

export interface PlayerClaimOutput {
  created: boolean
  claim: PlayerClaimResponse
}

export class PlayerClaimService implements GameApiService<
  PlayerClaimInput,
  PlayerClaimOutput
> {
  constructor(
    private readonly client: Pick<
      GameApiRedisClient,
      "eval" | "hget" | "sismember"
    > = RedisClient.getClient(),
    private readonly publishState = new GameStatePublishService()
  ) {}

  async execute({
    gameId,
    name,
    requestHeaders,
    logger,
  }: PlayerClaimInput): Promise<PlayerClaimOutput> {
    const normalizedName = redisLookupKey(name)
    const existingClaim = await this.findExistingClaim(requestHeaders, gameId)
    if (existingClaim) {
      if (redisLookupKey(existingClaim.name) !== normalizedName) {
        throw new ApiRouteError(ApiErrorCode.PLAYER_IDENTITY_EXISTS, 409)
      }
      return { created: false, claim: existingClaim }
    }

    const playerId = gameIds.createEntityId()
    const result = await executeGameScript(
      this.client,
      playerClaimScript,
      [
        redisKeys.game(gameId),
        redisKeys.cards(gameId),
        redisKeys.playerNames(gameId),
        redisKeys.players(gameId),
        redisKeys.gamePlayer(gameId, playerId),
      ],
      [normalizedName, playerId, name]
    )
    const [createdPlayerId, playerName, ready] = result
    if (createdPlayerId !== playerId) {
      throw new GameScriptContractError(
        GameScriptContractErrorCode.ADD_PLAYER_ID
      )
    }
    if (typeof playerName !== "string") {
      throw new GameScriptContractError(
        GameScriptContractErrorCode.ADD_PLAYER_NAME
      )
    }
    if (ready !== "0") {
      throw new GameScriptContractError(
        GameScriptContractErrorCode.ADD_PLAYER_READY_STATUS
      )
    }

    await this.publishState.execute({ gameId, logger })
    return {
      created: true,
      claim: { playerId: createdPlayerId, name: playerName, teamId: null },
    }
  }

  private async findExistingClaim(
    requestHeaders: Headers,
    gameId: string
  ): Promise<PlayerClaimResponse | null> {
    let identity: ReturnType<typeof Authorization.authorizePlayerRequest>
    try {
      identity = Authorization.authorizePlayerRequest(
        { headers: requestHeaders },
        gameId
      )
    } catch (error) {
      if (error instanceof AuthorizationError) return null
      throw error
    }

    const playerKey = redisKeys.gamePlayer(gameId, identity.playerId)
    const [name, isClaimed] = await Promise.all([
      this.client.hget(playerKey, "name"),
      this.client.sismember(redisKeys.players(gameId), identity.playerId),
    ])
    if (isClaimed !== 1 || !name) return null

    const teamId = await this.client.hget(playerKey, "team_id")
    return { playerId: identity.playerId, name, teamId: teamId || null }
  }
}
