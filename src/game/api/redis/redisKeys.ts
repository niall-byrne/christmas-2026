const TEAM_PLAYERS_SUFFIX = ":players"

export const redisKeys = {
  cards: (gameId: string) => `game:${gameId}:cards`,
  game: (gameId: string) => `game:${gameId}`,
  gameExpirationKeys: (gameId: string) => [
    redisKeys.game(gameId),
    redisKeys.cards(gameId),
    redisKeys.teams(gameId),
    redisKeys.teamNames(gameId),
    redisKeys.teamColors(gameId),
    redisKeys.players(gameId),
    redisKeys.playerNames(gameId),
    redisKeys.levelOne(gameId),
    redisKeys.levelOneReady(gameId),
    redisKeys.levelTwo(gameId),
    redisKeys.levelTwoReady(gameId),
  ],
  gamePlayer: (gameId: string, playerId: string) =>
    `game:${gameId}:player:${playerId}`,
  levelOne: (gameId: string) => `${redisKeys.game(gameId)}:level:1`,
  levelOnePlayer: (gameId: string, playerId: string) =>
    `${redisKeys.levelOne(gameId)}:player:${playerId}`,
  levelOnePlayerActive: (gameId: string, playerId: string) =>
    `${redisKeys.levelOnePlayer(gameId, playerId)}:active`,
  levelOnePlayerAnswered: (gameId: string, playerId: string) =>
    `${redisKeys.levelOnePlayer(gameId, playerId)}:answered`,
  levelOnePlayerPermutation: (gameId: string, playerId: string) =>
    `${redisKeys.levelOnePlayer(gameId, playerId)}:permutation`,
  levelOnePlayerQueue: (gameId: string, playerId: string) =>
    `${redisKeys.levelOnePlayer(gameId, playerId)}:queue`,
  levelOneReady: (gameId: string) => `${redisKeys.levelOne(gameId)}:ready`,
  levelOneTeamPassed: (gameId: string, teamId: string) =>
    `${redisKeys.levelOne(gameId)}:team:${teamId}:passed`,
  levelTwo: (gameId: string) => `${redisKeys.game(gameId)}:level:2`,
  levelTwoReady: (gameId: string) => `${redisKeys.levelTwo(gameId)}:ready`,
  levelTwoTeam: (gameId: string, teamId: string) =>
    `${redisKeys.levelTwo(gameId)}:team:${teamId}`,
  messageRateLimit: (gameId: string, playerId: string) =>
    `game:${gameId}:msg-rl:${playerId}`,
  player: (gameId: string, playerId: string) =>
    `game:${gameId}:player:${playerId}`,
  playerNames: (gameId: string) => `game:${gameId}:player_names`,
  players: (gameId: string) => `game:${gameId}:players`,
  removePlayerVote: (gameId: string, playerId: string) =>
    `game:${gameId}:remove-vote:${playerId}`,
  removePlayerVoteApprovals: (gameId: string, playerId: string) =>
    `game:${gameId}:remove-vote:${playerId}:approvals`,
  team: (gameId: string, teamId: string) =>
    `${redisKeys.teamPrefix(gameId)}${teamId}`,
  teamColors: (gameId: string) => `game:${gameId}:team_colors`,
  teamNames: (gameId: string) => `game:${gameId}:team_names`,
  teamPlayers: (gameId: string, teamId: string) =>
    `${redisKeys.team(gameId, teamId)}${redisKeys.teamPlayersSuffix}`,
  teamPlayersSuffix: TEAM_PLAYERS_SUFFIX,
  teamPrefix: (gameId: string) => `${redisKeys.game(gameId)}:team:`,
  teams: (gameId: string) => `game:${gameId}:teams`,
} as const
