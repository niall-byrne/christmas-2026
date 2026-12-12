import { GameEventType } from "@/contracts/game/api/data"
import {
  gameEventSchema,
  type GameMessageSentEvent,
  type GameStateChangedEvent,
} from "@/schemas/game/redis/gameStateEvent"
import {
  type GameClientEndpointLogger,
  gameClientLogger,
} from "@/game/ui/client/logger"

export class GameStateEvents {
  constructor(
    protected readonly gameId: string,
    protected readonly applySnapshot: (
      snapshot: GameStateChangedEvent["data"]
    ) => void,
    protected readonly logger: GameClientEndpointLogger = gameClientLogger,
    protected readonly onGameMessage: (
      message: GameMessageSentEvent["data"]
    ) => void
  ) {}

  handle(event: MessageEvent) {
    let payload: unknown
    try {
      payload = JSON.parse(event.data)
    } catch (error) {
      this.logger.warn("Ignoring malformed SSE JSON", {
        component: "GameStateEvents",
        gameId: this.gameId,
        dataLength: event.data.length,
        errorName:
          error instanceof SyntaxError ? "SyntaxError" : "UnknownError",
      })
      return
    }

    const eventType =
      typeof payload === "object" &&
      payload !== null &&
      "type" in payload &&
      typeof payload.type === "string"
        ? payload.type
        : undefined

    if (
      typeof payload === "object" &&
      payload !== null &&
      "type" in payload &&
      typeof payload.type === "string" &&
      payload.type !== GameEventType.STATE_CHANGED &&
      payload.type !== GameEventType.MESSAGE_SENT
    ) {
      this.logger.info("Ignoring unsupported SSE event", {
        component: "GameStateEvents",
        gameId: this.gameId,
        eventType: payload.type,
      })
      return
    }

    const parsed = gameEventSchema.safeParse(payload)
    if (!parsed.success) {
      this.logger.warn("Ignoring invalid SSE event", {
        component: "GameStateEvents",
        gameId: this.gameId,
        eventType,
        issues: parsed.error.issues.map(({ code, path, message }) => ({
          code,
          path,
          message,
        })),
      })
      return
    }

    if (parsed.data.type === GameEventType.MESSAGE_SENT) {
      if (parsed.data.data.gameId !== this.gameId) {
        this.logger.warn("Ignoring message event for another game", {
          component: "GameStateEvents",
          gameId: this.gameId,
          eventGameId: parsed.data.data.gameId,
          messageId: parsed.data.data.id,
        })
        return
      }

      this.onGameMessage(parsed.data.data)
      return
    }

    if (parsed.data.data.game.gameId !== this.gameId) {
      this.logger.warn("Ignoring event for another game", {
        component: "GameStateEvents",
        gameId: this.gameId,
        eventGameId: parsed.data.data.game.gameId,
        revision: parsed.data.data.game.revision,
      })
      return
    }

    this.logger.info("Applying game state event", {
      component: "GameStateEvents",
      gameId: this.gameId,
      revision: parsed.data.data.game.revision,
    })
    this.applySnapshot(parsed.data.data)
  }
}
