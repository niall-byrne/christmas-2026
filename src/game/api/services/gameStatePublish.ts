import "server-only"
import type { ApiEndpointLogger } from "@/contracts/game/api/logger"
import type { GameApiService } from "@/contracts/game/api"
import type { GameReadResponse } from "@/contracts/game/api/data/game"
import {
  InvalidGameStateReason,
  InvalidGameStateError,
} from "@/game/api/error/state"
import { GameState } from "@/game/api/redis/state"
import { gameStateChannel } from "@/game/api/redis/gameStateChannel"
import { GAME_SCRIPT_RESULT } from "@/game/api/redis/scripts/resultCodes"
import { GameEventType } from "@/contracts/game/api/data"
import { redisBroker } from "@/redis/api/broker"

export interface GameStatePublishInput {
  gameId: string
  logger: Pick<ApiEndpointLogger, "warn">
  result?: Array<string | number>
  snapshot?: GameReadResponse
}

export class GameStatePublishService implements GameApiService<
  GameStatePublishInput,
  void
> {
  async execute({
    gameId,
    logger,
    result,
    snapshot,
  }: GameStatePublishInput): Promise<void> {
    if (result?.[0] === GAME_SCRIPT_RESULT.NO_OP) return

    try {
      const state = snapshot ?? (await new GameState(gameId).read())
      if (!state) {
        throw new InvalidGameStateError(
          InvalidGameStateReason.COMMITTED_GAME_NOT_FOUND
        )
      }

      await redisBroker.publish(gameStateChannel(gameId), {
        type: GameEventType.STATE_CHANGED,
        data: state,
      })
    } catch (error) {
      logger.warn("Game state event publication failed after commit", {
        id: { gameId },
        error,
      })
    }
  }
}
