import "server-only"
import { GAME_SCRIPT_RESULT } from "@/game/api/redis/scripts/resultCodes"
import { levelOneClock } from "@/game/api/redis/scripts/levelOneClock"
import { levelOneValidation } from "@/game/api/redis/scripts/levelOneValidation"

export const gameReadSnapshotScript = `
  ${levelOneClock}
  ${levelOneValidation}
  if redis.call("TYPE", KEYS[1]).ok ~= "hash" then return { "INVALID_GAME_STATE" } end
  local gameHash = redis.call("HGETALL", KEYS[1])
  if #gameHash == 0 then
    return { "${GAME_SCRIPT_RESULT.NOT_FOUND}" }
  end

  local expired = "0"
  local level = redis.call("HGET", KEYS[1], "level")
  local levelOnePhase
  local levelOneDeadlineMs
  local levelNumber = tonumber(level or "0")
  if levelNumber and levelNumber >= 1 then
    local levelOneKey = KEYS[1] .. ":level:1"
    local levelOneType = redis.call("TYPE", levelOneKey).ok
    if levelOneType == "none" and level == "1" then
      return { "INVALID_GAME_STATE" }
    end
    if levelOneType == "hash" then
      local phaseStartedMs
      levelOnePhase, phaseStartedMs, levelOneDeadlineMs = levelOnePhaseState(levelOneKey)
      if not levelOnePhase then return { "INVALID_GAME_STATE" } end
      levelOnePhase, phaseStartedMs, levelOneDeadlineMs = normalizeLevelOneCountdown(KEYS[1], levelOneKey, levelOnePhase, phaseStartedMs, levelOneDeadlineMs)
    elseif levelOneType ~= "none" then
      return { "INVALID_GAME_STATE" }
    end
    if level == "1" and levelOnePhase == "level_countdown" then
      local nowMs = levelOneNow()
      if nowMs >= levelOneDeadlineMs then
        redis.call("HSET", levelOneKey,
          "roundStatus", "level_in_progress",
          "roundStartedAt", levelOneIso(levelOneDeadlineMs),
          "roundEndsAt", levelOneIso(levelOneDeadlineMs + 120000),
          "completedAt", "")
        redis.call("HINCRBY", KEYS[1], "revision", 1)
        gameHash = redis.call("HGETALL", KEYS[1])
      end
    elseif level == "1" and levelOnePhase == "level_in_progress" then
      local nowMs = levelOneNow()
      if nowMs >= levelOneDeadlineMs then
        redis.call("HSET", levelOneKey,
          "roundStatus", "level_complete",
          "completedAt", levelOneIso(nowMs))
        redis.call("HINCRBY", KEYS[1], "revision", 1)
        gameHash = redis.call("HGETALL", KEYS[1])
        expired = "1"
      end
    end
  end

  local cardsHash = redis.call("HGETALL", KEYS[2])
  local teamIds = redis.call("SMEMBERS", KEYS[3])
  local gamePlayerIds = redis.call("SMEMBERS", KEYS[4])
  local teams = {}
  local teamPrefix = KEYS[1] .. ":team:"

  for _, teamId in ipairs(teamIds) do
    local teamKey = teamPrefix .. teamId
    local teamHash = redis.call("HGETALL", teamKey)
    local playerIds = redis.call("SMEMBERS", teamKey .. ":players")
    local players = {}

    for _, playerId in ipairs(playerIds) do
      local playerHash = redis.call("HGETALL", KEYS[1] .. ":player:" .. playerId)
      table.insert(players, { playerId, playerHash })
    end

    table.insert(teams, { teamId, teamHash, players })
  end

  local unassigned = {}
  for _, playerId in ipairs(gamePlayerIds) do
    local playerKey = KEYS[1] .. ":player:" .. playerId
    local playerHash = redis.call("HGETALL", playerKey)
    local teamId = redis.call("HGET", playerKey, "team_id")
    if not teamId then
      table.insert(unassigned, { playerId, playerHash })
    end
  end

  local levelOne = { "0" }
  if tonumber(level or "0") >= 1 then
    local levelOneKey = KEYS[1] .. ":level:1"
    if redis.call("TYPE", levelOneKey).ok == "hash" then
      local levelHash = redis.call("HGETALL", levelOneKey)
    local levelPlayers = {}
    for _, playerId in ipairs(gamePlayerIds) do
      local playerLevelKey = levelOneKey .. ":player:" .. playerId
      table.insert(levelPlayers, {
        playerId,
        redis.call("HGETALL", playerLevelKey .. ":active"),
        redis.call("LRANGE", playerLevelKey .. ":queue", 0, -1),
        redis.call("SMEMBERS", playerLevelKey .. ":answered")
      })
    end
    local levelReadiness = {}
    for _, playerId in ipairs(gamePlayerIds) do
      local ready = "0"
      if levelOnePhase == "level_instructions" then
        ready = redis.call("SISMEMBER", levelOneKey .. ":ready", playerId) == 1 and "1" or "0"
      end
      table.insert(levelReadiness, { playerId, ready })
    end
    local levelTeams = {}
    for _, teamId in ipairs(teamIds) do
      table.insert(levelTeams, {
        teamId,
        redis.call("SMEMBERS", levelOneKey .. ":team:" .. teamId .. ":passed")
      })
    end
      levelOne = { "1", levelHash, levelPlayers, levelReadiness, levelTeams }
    end
  end

  return {
    "${GAME_SCRIPT_RESULT.SUCCESS}",
    gameHash,
    cardsHash,
    teams,
    unassigned,
    gamePlayerIds,
    levelOne,
    expired
  }
`
