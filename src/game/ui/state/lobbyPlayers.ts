import type { GameReadResponse } from "@/contracts/game/api/data/game"
import type { GamePlayerState } from "@/contracts/game/api/data/player"

export interface LobbyDisplayPlayer extends GamePlayerState {
  ready: boolean
  claimed?: boolean
}

export function getLobbyDisplayPlayers(
  snapshot: GameReadResponse
): LobbyDisplayPlayer[] {
  const claimedPlayers = snapshot.players.map((player) => ({
    ...player,
    ready: snapshot.lobby.readinessByPlayerId[player.playerId] ?? false,
    claimed: true,
  }))
  const claimedNames = new Set(claimedPlayers.map(({ name }) => name))
  const unclaimedPlayers = snapshot.game.recipients
    .filter((name) => !claimedNames.has(name))
    .map((name) => ({
      playerId: `unclaimed:${name}`,
      name,
      teamId: null,
      ready: false,
      claimed: false,
    }))

  return [...claimedPlayers, ...unclaimedPlayers]
}
