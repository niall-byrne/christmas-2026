import type { GameReadResponse } from "@/contracts/game/api/data/game"

export enum GameEventType {
  STATE_CHANGED = "game.state.changed",
  MESSAGE_SENT = "game.message.sent",
}

export interface GameStateChangedEvent {
  type: GameEventType.STATE_CHANGED
  data: GameReadResponse
}
