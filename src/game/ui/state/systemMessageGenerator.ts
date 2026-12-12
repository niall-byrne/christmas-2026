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
  const players = new Map<string, PlayerSnapshot>()

  for (const team of snapshot.teams) {
    for (const player of team.players) {
      players.set(player.playerId, {
        ...player,
        teamId: team.teamId,
      })
    }
  }

  for (const player of snapshot.unassignedPlayers) {
    players.set(player.playerId, {
      ...player,
      teamId: null,
    })
  }

  return players
}

export function generateGameSystemMessage(
  previous: GameReadResponse,
  current: GameReadResponse
): GameSystemMessage | null {
  const messages: string[] = []
  const gameId = current.gameId
  const previousTeams = new Map(
    previous.teams.map((team) => [team.teamId, team])
  )
  const currentTeams = new Map(current.teams.map((team) => [team.teamId, team]))

  if (
    previous.level === GAME_LOBBY_LEVEL &&
    current.level > GAME_LOBBY_LEVEL &&
    current.level < GAME_COMPLETE_LEVEL
  ) {
    messages.push("The game has started.")
  } else if (
    previous.level < GAME_COMPLETE_LEVEL &&
    current.level === GAME_COMPLETE_LEVEL
  ) {
    messages.push("The game is complete.")
  } else if (
    previous.level > GAME_LOBBY_LEVEL &&
    previous.level < GAME_COMPLETE_LEVEL &&
    current.level > GAME_LOBBY_LEVEL &&
    current.level < GAME_COMPLETE_LEVEL &&
    previous.level !== current.level
  ) {
    messages.push(`The game has advanced to stage ${current.level}.`)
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
    id: `system:${current.revision}`,
    gameId,
    text: messages.join(" "),
  }
}
