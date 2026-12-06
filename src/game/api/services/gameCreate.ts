import "server-only"
import type { GameApiRedisClient } from "@/game/api/redis/client"
import type { GameApiService } from "@/contracts/game/api"
import { GAME_LOBBY_LEVEL } from "@/contracts/game/api/data"
import { GameScriptContractErrorCode } from "@/contracts/game/api/data/gameScript"
import { GameScriptContractError } from "@/game/api/redis/scripts/errors/gameScriptContract"
import { serializeCardEntry } from "@/game/api/services/card"
import { gameIds } from "@/game/api/services/ids"
import { GameJoinRateLimitService } from "@/game/api/services/gameJoinRateLimit"
import { gamePasswords } from "@/game/api/services/password"
import { redisKeys } from "@/game/api/redis/redisKeys"
import { createGameScript } from "@/game/api/redis/scripts/createGame"
import { GAME_SCRIPT_RESULT } from "@/game/api/redis/scripts/resultCodes"
import { redisLookupKey } from "@/game/api/redis/redisLookupKey"
import { RedisClient } from "@/redis/api/client"

export interface GameCreateInput {
  name: string
  password: string
  bonusCard: string
  cards: Array<{ recipient: string; identifier: string }>
  requestHeaders: Headers
}

export interface GameCreateOutput {
  gameId: string
  name: string
  level: typeof GAME_LOBBY_LEVEL
}

export class GameCreateService implements GameApiService<
  GameCreateInput,
  GameCreateOutput
> {
  constructor(
    private readonly client: Pick<
      GameApiRedisClient,
      "eval"
    > = RedisClient.getClient(),
    private readonly rateLimit: Pick<
      GameJoinRateLimitService,
      "execute"
    > = new GameJoinRateLimitService()
  ) {}

  async execute(input: GameCreateInput): Promise<GameCreateOutput> {
    const { name, password, bonusCard, cards, requestHeaders } = input
    await this.rateLimit.execute({ requestHeaders })

    const gameId = gameIds.createGameId()
    const salt = gamePasswords.createSalt()
    const cardsLookup = Object.fromEntries(
      cards.map(({ recipient, identifier }) => [
        redisLookupKey(recipient),
        serializeCardEntry(recipient, identifier),
      ])
    )

    const gameHash = {
      level: String(GAME_LOBBY_LEVEL),
      revision: "1",
      created_at: new Date().toISOString(),
      name,
      password_hash: await gamePasswords.hash(password, salt),
      bonus_card: bonusCard,
    }

    const result: unknown = await this.client.eval(
      createGameScript,
      2,
      redisKeys.game(gameId),
      redisKeys.cards(gameId),
      JSON.stringify(gameHash),
      JSON.stringify(cardsLookup)
    )
    if (result !== GAME_SCRIPT_RESULT.SUCCESS) {
      throw new GameScriptContractError(
        GameScriptContractErrorCode.CREATE_GAME_RESULT
      )
    }

    return { gameId, name, level: GAME_LOBBY_LEVEL }
  }
}
