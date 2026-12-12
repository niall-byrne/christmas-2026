import "server-only"
import type { GameApiRedisClient } from "@/game/api/redis/client"
import type { GameApiService } from "@/contracts/game/api"
import type {
  GameJoinRequest,
  GameJoinResponse,
} from "@/contracts/game/api/data"
import { ApiErrorCode } from "@/contracts/game/api/data"
import { ApiRouteError } from "@/game/api/error/endpoint"
import { GameJoinRateLimitService } from "@/game/api/services/gameJoinRateLimit"
import { gamePasswords } from "@/game/api/services/password"
import { redisKeys } from "@/game/api/redis/redisKeys"
import { RedisClient } from "@/redis/api/client"

export interface GameJoinInput extends GameJoinRequest {
  gameId: string
  requestHeaders: Headers
}

export type GameJoinOutput = GameJoinResponse

export class GameJoinService implements GameApiService<
  GameJoinInput,
  GameJoinOutput
> {
  constructor(
    private readonly client: Pick<
      GameApiRedisClient,
      "hget"
    > = RedisClient.getClient(),
    private readonly rateLimit: Pick<
      GameJoinRateLimitService,
      "execute"
    > = new GameJoinRateLimitService()
  ) {}

  async execute({
    gameId,
    password,
    requestHeaders,
  }: GameJoinInput): Promise<GameJoinOutput> {
    await this.rateLimit.execute({ requestHeaders })

    const storedHash = await this.client.hget(
      redisKeys.game(gameId),
      "password_hash"
    )
    if (!storedHash) {
      throw new ApiRouteError(ApiErrorCode.GAME_NOT_FOUND, 404)
    }
    if (!(await gamePasswords.verify(password, storedHash))) {
      throw new ApiRouteError(ApiErrorCode.INCORRECT_GAME_PASSWORD, 401)
    }

    return { gameId }
  }
}
