import "server-only"
import { ApiErrorCode } from "@/contracts/game/api/data"
import { LEVEL_TWO_TUNING } from "@/contracts/game/api/data/levelTwo"
import { gameMutationValidation } from "@/game/api/redis/scripts/mutationValidation"
import { GAME_SCRIPT_RESULT } from "@/game/api/redis/scripts/resultCodes"

enum LobbyStartRedisError {
  INVALID_GAME_STATE = "INVALID_GAME_STATE",
}

enum LobbyReadyState {
  NOT_READY = "0",
  READY = "1",
}

enum LobbyLevel {
  LOBBY = "0",
  STARTED = "2",
}

enum LobbyStartInvalidStateReason {
  CLAIMED_PLAYER_ASSIGNED_OUTSIDE_ROSTER = "claimed player assigned outside roster",
  DUPLICATE_CLAIMED_PLAYER = "duplicate claimed player",
  DUPLICATE_PLAYER_IN_TEAM_ROSTER = "duplicate player in team roster",
  DUPLICATE_TEAM_ASSIGNMENT = "duplicate team assignment",
  INVALID_CLAIMED_PLAYER_READY_STATE = "invalid claimed player ready state",
  INVALID_GAME_HASH_OR_REVISION = "invalid game hash or revision",
  INVALID_TEAMS_OR_PLAYERS_KEY_TYPE = "invalid teams or players key type",
  MISSING_CLAIMED_PLAYER_NAME = "missing claimed player name",
  MISSING_CLAIMED_PLAYER_RECORD = "missing claimed player record",
  MISSING_GAME_LEVEL = "missing game level",
  MISSING_TEAM_OR_INVALID_KEY_TYPE = "missing team or invalid team key type",
  MORE_THAN_SIX_TEAMS = "more than six teams",
  PLAYER_APPEARS_IN_WRONG_TEAM = "player appears in wrong team",
  PLAYER_ASSIGNED_TO_MISSING_TEAM = "player assigned to missing team",
  TEAM_HAS_MORE_THAN_TWO_PLAYERS = "team has more than two players",
  TEAM_ROSTER_CONTAINS_UNCLAIMED_PLAYER = "team roster contains unclaimed player",
  TEAM_ROSTER_DISAGREES_WITH_PLAYER_TEAM = "team roster disagrees with player team_id",
}

export const gameLobbyTransitionScript = `
  ${gameMutationValidation}

  local function invalidLobbyStartState(reason)
    return redis.error_reply("${LobbyStartRedisError.INVALID_GAME_STATE}: " .. reason)
  end

  local gameKey = KEYS[1]

  if redis.call("EXISTS", gameKey) == 0 then
    return { "${ApiErrorCode.GAME_NOT_FOUND}" }
  end

  if not keyHasType(gameKey, "hash") or not revisionCanIncrement(gameKey) then
    return invalidLobbyStartState("${LobbyStartInvalidStateReason.INVALID_GAME_HASH_OR_REVISION}")
  end

  local level = redis.call("HGET", gameKey, "level")
  if not level then
    return invalidLobbyStartState("${LobbyStartInvalidStateReason.MISSING_GAME_LEVEL}")
  end
  local expectedRevision = tonumber(ARGV[1])
  local currentRevision = tonumber(redis.call("HGET", gameKey, "revision"))
  if expectedRevision == nil or currentRevision ~= expectedRevision then
    return { "${ApiErrorCode.GAME_REVISION_CONFLICT}" }
  end
  if level ~= "${LobbyLevel.LOBBY}" then
    return { "${ApiErrorCode.GAME_NOT_IN_LOBBY}" }
  end

  local teamsKey = KEYS[2]
  local playersKey = KEYS[3]
  local teamPrefix = ARGV[2]
  local teamPlayersSuffix = ARGV[3]

  if not keyHasType(teamsKey, "set")
    or not keyHasType(playersKey, "set") then
    return invalidLobbyStartState("${LobbyStartInvalidStateReason.INVALID_TEAMS_OR_PLAYERS_KEY_TYPE}")
  end

  local teamIds = redis.call("SMEMBERS", teamsKey)
  if #teamIds > 6 then
    return invalidLobbyStartState("${LobbyStartInvalidStateReason.MORE_THAN_SIX_TEAMS}")
  end

  local claimedIds = redis.call("SMEMBERS", playersKey)
  local claimed = {}
  local assigned = {}
  local unassignedCount = 0
  local allReady = true

  for _, playerId in ipairs(claimedIds) do
    local playerKey = gameKey .. ":player:" .. playerId
    if claimed[playerId] then
      return invalidLobbyStartState("${LobbyStartInvalidStateReason.DUPLICATE_CLAIMED_PLAYER}")
    end
    claimed[playerId] = true

    if not keyHasType(playerKey, "hash") or redis.call("EXISTS", playerKey) == 0 then
      return invalidLobbyStartState("${LobbyStartInvalidStateReason.MISSING_CLAIMED_PLAYER_RECORD}")
    end

    local name = redis.call("HGET", playerKey, "name")
    if not name or name == "" then
      return invalidLobbyStartState("${LobbyStartInvalidStateReason.MISSING_CLAIMED_PLAYER_NAME}")
    end

    local teamId = redis.call("HGET", playerKey, "team_id")
    local ready = redis.call("HGET", playerKey, "ready")
    if ready ~= "${LobbyReadyState.NOT_READY}" and ready ~= "${LobbyReadyState.READY}" then
      return invalidLobbyStartState("${LobbyStartInvalidStateReason.INVALID_CLAIMED_PLAYER_READY_STATE}")
    end

    if not teamId or teamId == "" then
      unassignedCount = unassignedCount + 1
    else
      if redis.call("SISMEMBER", teamsKey, teamId) ~= 1 then
        return invalidLobbyStartState("${LobbyStartInvalidStateReason.PLAYER_ASSIGNED_TO_MISSING_TEAM}")
      end
      assigned[playerId] = teamId
      if assigned[playerId] ~= teamId then
        return invalidLobbyStartState("${LobbyStartInvalidStateReason.DUPLICATE_TEAM_ASSIGNMENT}")
      end
    end

    if ready ~= "${LobbyReadyState.READY}" then
      allReady = false
    end
  end

  local teamCount = #teamIds
  if teamCount == 0 then
    return { "${ApiErrorCode.LOBBY_CONSENSUS_NOT_MET}" }
  end

  for _, teamId in ipairs(teamIds) do
    local teamKey = teamPrefix .. teamId
    local teamPlayersKey = teamPrefix .. teamId .. teamPlayersSuffix

    if not keyHasType(teamKey, "hash")
      or redis.call("EXISTS", teamKey) == 0
      or not keyHasType(teamPlayersKey, "set") then
      return invalidLobbyStartState("${LobbyStartInvalidStateReason.MISSING_TEAM_OR_INVALID_KEY_TYPE}")
    end

    local roster = redis.call("SMEMBERS", teamPlayersKey)
    if #roster > 2 then
      return invalidLobbyStartState("${LobbyStartInvalidStateReason.TEAM_HAS_MORE_THAN_TWO_PLAYERS}")
    end

    local rosterCount = {}
    for _, playerId in ipairs(roster) do
      if rosterCount[playerId] then
        return invalidLobbyStartState("${LobbyStartInvalidStateReason.DUPLICATE_PLAYER_IN_TEAM_ROSTER}")
      end
      rosterCount[playerId] = true

      if redis.call("SISMEMBER", playersKey, playerId) ~= 1 then
        return invalidLobbyStartState("${LobbyStartInvalidStateReason.TEAM_ROSTER_CONTAINS_UNCLAIMED_PLAYER}")
      end
      local playerTeamId = redis.call("HGET", gameKey .. ":player:" .. playerId, "team_id")
      if playerTeamId ~= teamId then
        return invalidLobbyStartState("${LobbyStartInvalidStateReason.TEAM_ROSTER_DISAGREES_WITH_PLAYER_TEAM}")
      end
      if assigned[playerId] ~= teamId then
        return invalidLobbyStartState("${LobbyStartInvalidStateReason.PLAYER_APPEARS_IN_WRONG_TEAM}")
      end
    end
  end

  local assignedCount = 0
  for _, teamId in ipairs(teamIds) do
    local roster = redis.call("SMEMBERS", teamPrefix .. teamId .. teamPlayersSuffix)
    assignedCount = assignedCount + #roster
  end

  for playerId, teamId in pairs(assigned) do
    if teamId then
      local inRoster = redis.call("SISMEMBER", teamPrefix .. teamId .. teamPlayersSuffix, playerId)
      if inRoster ~= 1 then
        return invalidLobbyStartState("${LobbyStartInvalidStateReason.CLAIMED_PLAYER_ASSIGNED_OUTSIDE_ROSTER}")
      end
    end
  end

  if teamCount > 0 then
    for _, teamId in ipairs(teamIds) do
      local rosterCount = redis.call("SCARD", teamPrefix .. teamId .. teamPlayersSuffix)
      if rosterCount ~= 2 then
        return { "${ApiErrorCode.LOBBY_CONSENSUS_NOT_MET}" }
      end
    end
  end

  if unassignedCount > 0 or assignedCount ~= #claimedIds or not allReady then
    return { "${ApiErrorCode.LOBBY_CONSENSUS_NOT_MET}" }
  end

  for _, playerId in ipairs(claimedIds) do
    redis.call("DEL", gameKey .. ":remove-vote:" .. playerId)
    redis.call("DEL", gameKey .. ":remove-vote:" .. playerId .. ":approvals")
  end

  redis.call("HSET", gameKey, "level", "${LobbyLevel.STARTED}")
  local levelOneKey = gameKey .. ":level:1"
  redis.call("DEL", levelOneKey)
  redis.call("DEL", levelOneKey .. ":ready")
  redis.call("DEL", levelOneKey .. ":done")
  redis.call("HSET", levelOneKey,
    "roundStatus", "level_instructions",
    "roundStartedAt", "",
    "roundEndsAt", "",
    "completedAt", "")
  for _, teamId in ipairs(teamIds) do
    redis.call("HSET", levelOneKey,
      "passedAny:" .. teamId, "false",
      "completionBonus:" .. teamId, "false")
    redis.call("DEL", levelOneKey .. ":team:" .. teamId .. ":passed")
  end
  for _, playerId in ipairs(claimedIds) do
    local playerLevelKey = levelOneKey .. ":player:" .. playerId
    redis.call("DEL", playerLevelKey,
      playerLevelKey .. ":active",
      playerLevelKey .. ":queue",
      playerLevelKey .. ":answered",
      playerLevelKey .. ":permutation")
  end

  local levelTwoKey = gameKey .. ":level:2"
  redis.call("DEL", levelTwoKey)
  redis.call("DEL", levelTwoKey .. ":ready")
  redis.call("HSET", levelTwoKey,
    "roundStatus", "level_instructions",
    "roundStartedAt", "",
    "roundEndsAt", "",
    "completedAt", "")
  for _, playerId in ipairs(claimedIds) do
    redis.call("HSET", levelTwoKey, "readiness:" .. playerId, "false")
  end
  for _, teamId in ipairs(teamIds) do
    redis.call("HSET", levelTwoKey .. ":team:" .. teamId,
      "planterPlayerId", "",
      "decoratorPlayerId", "",
      "levelTwoPoints", "0",
      "remainingExpensiveOrnaments", "${LEVEL_TWO_TUNING.startingExpensiveOrnaments}",
      "lastDropAt", "",
      "treePositionX", "${LEVEL_TWO_TUNING.laneMinX}",
      "treeMode", "idle",
      "treePlantReadyAt", "",
      "treeStationarySince", "",
      "treeTackledUntil", "",
      "treeLastMovedAt", "",
      "treeLastUpdatedAt", "",
      "treeSyncGraceRemaining", "${LEVEL_TWO_TUNING.positionGracePxOrLanePct}",
      "dogStatus", "hidden",
      "dogPositionX", "${LEVEL_TWO_TUNING.laneMaxX}",
      "dogSpawnedAt", "",
      "dogLastUpdatedAt", "",
      "dogSyncGraceRemaining", "${LEVEL_TWO_TUNING.positionGracePxOrLanePct}",
      "hungOrnaments", "[]",
      "activeDrops", "[]")
  end

  local revision = redis.call("HINCRBY", gameKey, "revision", 1)

  return { "${GAME_SCRIPT_RESULT.SUCCESS}", revision }
`
