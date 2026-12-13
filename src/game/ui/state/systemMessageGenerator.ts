import {
  GAME_COMPLETE_LEVEL,
  GAME_LOBBY_LEVEL,
  type GameReadResponse,
} from "@/contracts/game/api/data/game"
import type { GameSystemMessage } from "@/contracts/game/ui/systemMessage"

export type { GameSystemMessage } from "@/contracts/game/ui/systemMessage"

type PlayerSnapshot = {
  playerId: string
  name: string
  ready: boolean
  teamId: string | null
}

class GameSystemMessageGenerator {
  generate(
    previous: GameReadResponse,
    current: GameReadResponse
  ): GameSystemMessage | null {
    const messages: string[] = []
    const previousTeams = new Map(
      previous.teams.map((team) => [team.teamId, team])
    )
    const currentTeams = new Map(
      current.teams.map((team) => [team.teamId, team])
    )

    messages.push(...this.gameProgressMessages(previous, current))
    messages.push(
      ...this.levelOneMessages(previous, current, previousTeams, currentTeams)
    )
    messages.push(
      ...this.teamMessages(previous, current, previousTeams, currentTeams)
    )
    messages.push(
      ...this.playerMessages(previous, current, previousTeams, currentTeams)
    )

    if (messages.length === 0) return null
    return {
      kind: "system",
      id: `system:${current.game.revision}`,
      gameId: current.game.gameId,
      text: messages.join(" "),
    }
  }

  private gameProgressMessages(
    previous: GameReadResponse,
    current: GameReadResponse
  ): string[] {
    if (
      previous.game.currentLevel === GAME_LOBBY_LEVEL &&
      current.game.currentLevel > GAME_LOBBY_LEVEL &&
      current.game.currentLevel < GAME_COMPLETE_LEVEL
    )
      return ["The game has started."]
    if (
      previous.game.currentLevel < GAME_COMPLETE_LEVEL &&
      current.game.currentLevel === GAME_COMPLETE_LEVEL
    )
      return ["The game is complete."]
    if (
      previous.game.currentLevel > GAME_LOBBY_LEVEL &&
      previous.game.currentLevel < GAME_COMPLETE_LEVEL &&
      current.game.currentLevel > GAME_LOBBY_LEVEL &&
      current.game.currentLevel < GAME_COMPLETE_LEVEL &&
      previous.game.currentLevel !== current.game.currentLevel
    )
      return [`The game has advanced to stage ${current.game.currentLevel}.`]
    return []
  }

  private levelOneMessages(
    previous: GameReadResponse,
    current: GameReadResponse,
    previousTeams: Map<string, (typeof previous.teams)[number]>,
    currentTeams: Map<string, (typeof current.teams)[number]>
  ): string[] {
    const messages: string[] = []
    const previousLevelOne = previous.levels[1]
    const currentLevelOne = current.levels[1]

    if (
      previousLevelOne?.roundStatus === "level_in_progress" &&
      currentLevelOne?.roundStatus === "level_complete"
    )
      messages.push("The Level One round has ended.")

    for (const team of current.teams) {
      const previousTeam = previousTeams.get(team.teamId)
      if (!previousTeam || previousTeam.score === team.score) continue
      const scoreDelta = team.score - previousTeam.score
      const bonusAwarded =
        previousLevelOne?.completionBonusAwardedByTeamId[team.teamId] ===
          false &&
        currentLevelOne?.completionBonusAwardedByTeamId[team.teamId] === true
      if (bonusAwarded) {
        const answerDelta = scoreDelta - 500
        if (answerDelta > 0)
          messages.push(
            `Team ${team.name} earned ${answerDelta} Level One points.`
          )
        messages.push(
          `Team ${team.name} received the 500-point Level One completion bonus. Its score is now ${team.score}.`
        )
      } else if (scoreDelta > 0 && currentLevelOne) {
        messages.push(
          `Team ${team.name} earned ${scoreDelta} Level One points. Its score is now ${team.score}.`
        )
      } else {
        messages.push(`Team ${team.name}'s score is now ${team.score}.`)
      }
    }

    if (previousLevelOne && currentLevelOne) {
      for (const [teamId, passedLyrics] of Object.entries(
        currentLevelOne.passedLyricsByTeamId
      )) {
        const previousPassed =
          previousLevelOne.passedLyricsByTeamId[teamId] ?? []
        if (passedLyrics.length > previousPassed.length) {
          const team = currentTeams.get(teamId)
          messages.push(
            `A Level One lyric was passed${team ? ` on Team ${team.name}` : ""}.`
          )
        }
      }
    }
    return messages
  }

  private teamMessages(
    previous: GameReadResponse,
    current: GameReadResponse,
    previousTeams: Map<string, (typeof previous.teams)[number]>,
    currentTeams: Map<string, (typeof current.teams)[number]>
  ): string[] {
    const messages: string[] = []
    for (const team of current.teams) {
      if (!previousTeams.has(team.teamId))
        messages.push(`Team ${team.name} was created.`)
    }
    for (const team of previous.teams) {
      if (!currentTeams.has(team.teamId))
        messages.push(`Team ${team.name} was removed.`)
    }
    return messages
  }

  private playerMessages(
    previous: GameReadResponse,
    current: GameReadResponse,
    previousTeams: Map<string, (typeof previous.teams)[number]>,
    currentTeams: Map<string, (typeof current.teams)[number]>
  ): string[] {
    const messages: string[] = []
    const previousPlayers = this.getPlayers(previous)
    const currentPlayers = this.getPlayers(current)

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
        if (!previousTeam && currentTeam)
          messages.push(`${player.name} joined ${currentTeam.name}.`)
        else if (previousTeam && !currentTeam)
          messages.push(`${player.name} left ${previousTeam.name}.`)
        else if (previousTeam && currentTeam)
          messages.push(
            `${player.name} moved from ${previousTeam.name} to ${currentTeam.name}.`
          )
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
      if (!currentPlayers.has(player.playerId))
        messages.push(`${player.name} left the game.`)
    }
    return messages
  }

  private getPlayers(snapshot: GameReadResponse): Map<string, PlayerSnapshot> {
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
}

const generator = new GameSystemMessageGenerator()

export function generateGameSystemMessage(
  previous: GameReadResponse,
  current: GameReadResponse
): GameSystemMessage | null {
  return generator.generate(previous, current)
}
