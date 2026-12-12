import {
  GAME_COMPLETE_LEVEL,
  GAME_LOBBY_LEVEL,
  type GameReadResponse,
} from "@/contracts/game/api/data/game"

export type GameSystemMessage = {
  kind: "system"
  id: string
  gameId: string
  text: string
}

type PlayerSnapshot = {
  playerId: string
  name: string
  ready: boolean
  teamId: string | null
}

function getPlayers(snapshot: GameReadResponse): Map<string, PlayerSnapshot> {
  return new Map(
    snapshot.players.map((player) => [
      player.playerId,
      {
        ...player,
        ready: snapshot.lobby.readinessByPlayerId[player.playerId] ?? false,
      },
    ])
  )
}

export function generateGameSystemMessage(
  previous: GameReadResponse,
  current: GameReadResponse
): GameSystemMessage | null {
  const messages: string[] = []
  const gameId = current.game.gameId
  const previousTeams = new Map(
    previous.teams.map((team) => [team.teamId, team])
  )
  const currentTeams = new Map(current.teams.map((team) => [team.teamId, team]))

  if (
    previous.game.currentLevel === GAME_LOBBY_LEVEL &&
    current.game.currentLevel > GAME_LOBBY_LEVEL &&
    current.game.currentLevel < GAME_COMPLETE_LEVEL
  ) {
    messages.push("The game has started.")
  } else if (
    previous.game.currentLevel < GAME_COMPLETE_LEVEL &&
    current.game.currentLevel === GAME_COMPLETE_LEVEL
  ) {
    messages.push("The game is complete.")
  } else if (
    previous.game.currentLevel > GAME_LOBBY_LEVEL &&
    previous.game.currentLevel < GAME_COMPLETE_LEVEL &&
    current.game.currentLevel > GAME_LOBBY_LEVEL &&
    current.game.currentLevel < GAME_COMPLETE_LEVEL &&
    previous.game.currentLevel !== current.game.currentLevel
  ) {
    messages.push(
      `The game has advanced to stage ${current.game.currentLevel}.`
    )
  }

  for (const team of current.teams) {
    const previousTeam = previousTeams.get(team.teamId)
    if (!previousTeam) {
      messages.push(`Team ${team.name} was created.`)
    } else if (previousTeam.score !== team.score) {
      messages.push(`Team ${team.name}'s score is now ${team.score}.`)
    }
  }

  for (const team of previous.teams) {
    if (!currentTeams.has(team.teamId)) {
      messages.push(`Team ${team.name} was removed.`)
    }
  }

  const previousPlayers = getPlayers(previous)
  const currentPlayers = getPlayers(current)

  for (const player of currentPlayers.values()) {
    const previousPlayer = previousPlayers.get(player.playerId)
    if (!previousPlayer) {
      messages.push(`${player.name} claimed a name.`)
      continue
    }

    if (previousPlayer.teamId !== player.teamId) {
      const previousTeam = previousPlayer.teamId
        ? previousTeams.get(previousPlayer.teamId)
        : undefined
      const currentTeam = player.teamId
        ? currentTeams.get(player.teamId)
        : undefined

      if (!previousTeam && currentTeam) {
        messages.push(`${player.name} joined ${currentTeam.name}.`)
      } else if (previousTeam && !currentTeam) {
        messages.push(`${player.name} left ${previousTeam.name}.`)
      } else if (previousTeam && currentTeam) {
        messages.push(
          `${player.name} moved from ${previousTeam.name} to ${currentTeam.name}.`
        )
      }
    }

    if (previousPlayer.ready !== player.ready) {
      messages.push(
        player.ready
          ? `${player.name} is ready.`
          : `${player.name} is not ready.`
      )
    }
  }

  for (const player of previousPlayers.values()) {
    if (!currentPlayers.has(player.playerId)) {
      messages.push(`${player.name} left the game.`)
    }
  }

  if (messages.length === 0) return null

  return {
    kind: "system",
    id: `system:${current.game.revision}`,
    gameId,
    text: messages.join(" "),
  }
}
