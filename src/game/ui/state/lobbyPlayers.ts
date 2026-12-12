import type { GameReadResponse } from "@/contracts/game/api/data/game"
import type { GamePlayerState } from "@/contracts/game/api/data/player"

export interface LobbyDisplayPlayer extends GamePlayerState {
  ready: boolean
}

export function getLobbyDisplayPlayers(
  snapshot: GameReadResponse
): LobbyDisplayPlayer[] {
  return snapshot.players.map((player) => ({
    ...player,
    ready: snapshot.lobby.readinessByPlayerId[player.playerId],
  }))
}
