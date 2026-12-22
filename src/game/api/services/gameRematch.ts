import "server-only"

import type { ApiEndpointLogger } from "@/contracts/game/api/logger"
import type { GameApiService } from "@/contracts/game/api"
import {
  ApiErrorCode,
  GAME_COMPLETE_LEVEL,
  GAME_LOBBY_LEVEL,
} from "@/contracts/game/api/data"
import { ApiRouteError } from "@/game/api/error/endpoint"
import { GameCreateService } from "@/game/api/services/gameCreate"
import { GameReadService } from "@/game/api/services/gameRead"
import { GameStatePublishService } from "@/game/api/services/gameStatePublish"
import { RedisClient } from "@/redis/api/client"
import { redisKeys } from "@/game/api/redis/redisKeys"

export interface GameRematchInput {
  gameId: string
  password: string
  requestHeaders: Headers
  logger: Pick<ApiEndpointLogger, "info" | "warn">
}

export interface GameRematchOutput {
  gameId: string
  name: string
  level: typeof GAME_LOBBY_LEVEL
}

export class GameRematchService implements GameApiService<
  GameRematchInput,
  GameRematchOutput
> {
  constructor(private readonly client = RedisClient.getClient()) {}

  private async publishRematchNotification(input: GameRematchInput) {
    await this.client.hincrby(redisKeys.game(input.gameId), "revision", 1)
    const snapshot = await new GameReadService().execute({
      gameId: input.gameId,
      logger: input.logger,
    })
    await new GameStatePublishService().execute({
      gameId: input.gameId,
      logger: input.logger,
      snapshot,
    })
  }

  private async waitForRematch(
    input: GameRematchInput,
    snapshotName: string
  ): Promise<GameRematchOutput | null> {
    for (let attempt = 0; attempt < 10; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 50))
      const snapshot = await new GameReadService().execute({
        gameId: input.gameId,
        logger: input.logger,
      })
      const rematch =
        snapshot.game.currentLevel === GAME_COMPLETE_LEVEL
          ? snapshot.game.completion.rematch
          : undefined
      if (rematch) {
        return {
          gameId: rematch.gameId,
          name: snapshotName,
          level: GAME_LOBBY_LEVEL,
        }
      }
    }
    return null
  }

  async execute(input: GameRematchInput): Promise<GameRematchOutput> {
    const snapshot = await new GameReadService().execute({
      gameId: input.gameId,
      logger: input.logger,
    })

    if (snapshot.game.currentLevel !== GAME_COMPLETE_LEVEL) {
      throw new ApiRouteError(ApiErrorCode.ROUND_INACTIVE, 409)
    }

    if (snapshot.game.completion.rematch) {
      await this.publishRematchNotification(input)
      return {
        gameId: snapshot.game.completion.rematch.gameId,
        name: snapshot.game.name,
        level: GAME_LOBBY_LEVEL,
      }
    }

    const reservation = await this.client.eval(
      `
        if redis.call("EXISTS", KEYS[1]) == 0 then
          return { 0 }
        end
        local gameId = redis.call("HGET", KEYS[1], "rematch_game_id")
        local password = redis.call("HGET", KEYS[1], "rematch_password")
        if gameId and password then
          return { 2, gameId, password }
        end
        local pendingAt = redis.call("HGET", KEYS[1], "rematch_pending_at")
        if pendingAt then
          local time = redis.call("TIME")
          if tonumber(time[1]) - tonumber(pendingAt) < 10 then
            return { 3 }
          end
          redis.call("HDEL", KEYS[1], "rematch_pending", "rematch_pending_at")
        end
        local time = redis.call("TIME")
        redis.call("HSET", KEYS[1], "rematch_pending", "1", "rematch_pending_at", time[1])
        return { 1 }
      `,
      1,
      redisKeys.game(input.gameId)
    )

    if (!Array.isArray(reservation)) {
      throw new ApiRouteError(ApiErrorCode.GAME_NOT_FOUND, 404)
    }

    if (reservation[0] === 0) {
      throw new ApiRouteError(ApiErrorCode.GAME_NOT_FOUND, 404)
    }

    if (reservation[0] === 2) {
      await this.publishRematchNotification(input)
      return {
        gameId: String(reservation[1]),
        name: snapshot.game.name,
        level: GAME_LOBBY_LEVEL,
      }
    }

    if (reservation[0] === 3) {
      const pendingRematch = await this.waitForRematch(
        input,
        snapshot.game.name
      )
      if (pendingRematch) return pendingRematch
      throw new ApiRouteError(ApiErrorCode.ROUND_INACTIVE, 409)
    }

    let created
    try {
      created = await new GameCreateService().execute({
        name: snapshot.game.name,
        password: input.password,
        bonusCard: snapshot.game.completion.bonusCard,
        cards: snapshot.game.completion.cards,
        requestHeaders: input.requestHeaders,
      })
    } catch (error) {
      await this.client.eval(
        `redis.call("HDEL", KEYS[1], "rematch_pending", "rematch_pending_at")`,
        1,
        redisKeys.game(input.gameId)
      )
      throw error
    }

    const rematchUpdated = await this.client.eval(
      `
        if redis.call("EXISTS", KEYS[1]) == 0 then
          return 0
        end
        local gameId = redis.call("HGET", KEYS[1], "rematch_game_id")
        local password = redis.call("HGET", KEYS[1], "rematch_password")
        if gameId and password then
          return { 2, gameId, password }
        end
        redis.call("HSET", KEYS[1], "rematch_game_id", ARGV[1], "rematch_password", ARGV[2])
        redis.call("HDEL", KEYS[1], "rematch_pending", "rematch_pending_at")
        redis.call("HINCRBY", KEYS[1], "revision", 1)
        return { 1 }
      `,
      1,
      redisKeys.game(input.gameId),
      created.gameId,
      input.password
    )

    if (!Array.isArray(rematchUpdated) || rematchUpdated[0] === 0) {
      throw new ApiRouteError(ApiErrorCode.GAME_NOT_FOUND, 404)
    }

    if (rematchUpdated[0] === 2) {
      await this.publishRematchNotification(input)
      return {
        gameId: String(rematchUpdated[1]),
        name: snapshot.game.name,
        level: GAME_LOBBY_LEVEL,
      }
    }

    const rematchSnapshot = await new GameReadService().execute({
      gameId: input.gameId,
      logger: input.logger,
    })

    await new GameStatePublishService().execute({
      gameId: input.gameId,
      logger: input.logger,
      snapshot: rematchSnapshot,
    })

    return {
      gameId: created.gameId,
      name: created.name,
      level: created.level,
    }
  }
}
