import "server-only"
import { ApiErrorCode } from "@/contracts/game/api/data"
import { gameMutationValidation } from "@/game/api/redis/scripts/mutationValidation"
import { GAME_SCRIPT_RESULT } from "@/game/api/redis/scripts/resultCodes"
import { levelOneClock } from "@/game/api/redis/scripts/levelOneClock"
import { levelOneValidation } from "@/game/api/redis/scripts/levelOneValidation"

export const levelOneAnswerScript = `
  ${gameMutationValidation}
  ${levelOneClock}
  ${levelOneValidation}

  local gameKey = KEYS[1]
  local playerKey = KEYS[2]
  local playersKey = KEYS[3]
  local teamsKey = KEYS[4]
  local levelOneKey = KEYS[5]
  local playerId = ARGV[1]
  local submittedSpaced = ARGV[2]
  local submittedCompact = ARGV[3]

  if redis.call("EXISTS", gameKey) == 0 then return { "${ApiErrorCode.GAME_NOT_FOUND}" } end
  if redis.call("HGET", gameKey, "level") ~= "1" then return { "${ApiErrorCode.ROUND_INACTIVE}" } end
  if not keyHasType(gameKey, "hash") or not revisionCanIncrement(gameKey)
    or not keyHasType(playersKey, "set") or not keyHasType(teamsKey, "set")
    or not keyHasType(levelOneKey, "hash") or redis.call("EXISTS", levelOneKey) == 0 then
    return { "${ApiErrorCode.INVALID_GAME_STATE}" }
  end

  local status, phaseStartedMs, expiryMs = levelOnePhaseState(levelOneKey)
  status, phaseStartedMs, expiryMs = normalizeLevelOneCountdown(gameKey, levelOneKey, status, phaseStartedMs, expiryMs)
  if not status then return { "${ApiErrorCode.INVALID_GAME_STATE}" } end
  if status == "level_complete" then
    return { "${ApiErrorCode.ROUND_EXPIRED}" }
  end
  if status ~= "level_in_progress" then return { "${ApiErrorCode.ROUND_INACTIVE}" } end
  local nowMs = levelOneNow()
  if nowMs >= expiryMs then
    redis.call("HSET", levelOneKey, "roundStatus", "level_complete", "completedAt", levelOneIso(nowMs))
    redis.call("HINCRBY", gameKey, "revision", 1)
    return { "${GAME_SCRIPT_RESULT.SUCCESS}", "ROUND_EXPIRED" }
  end

  if not keyHasType(playerKey, "hash") or redis.call("EXISTS", playerKey) == 0
    or redis.call("SISMEMBER", playersKey, playerId) ~= 1 then
    return { "${ApiErrorCode.PLAYER_NOT_FOUND}" }
  end
  local teamId = redis.call("HGET", playerKey, "team_id")
  if not teamId or redis.call("SISMEMBER", teamsKey, teamId) ~= 1 then
    return { "${ApiErrorCode.TEAM_NOT_READY}" }
  end

  local playerLevelKey = levelOneKey .. ":player:" .. playerId
  local activeKey = playerLevelKey .. ":active"
  local answeredKey = playerLevelKey .. ":answered"
  local teamKey = gameKey .. ":team:" .. teamId
  local teamRosterKey = teamKey .. ":players"
  if not keyHasType(activeKey, "hash") or not keyHasType(answeredKey, "set")
    or not keyHasType(teamKey, "hash") or not keyHasType(teamRosterKey, "set") then
    return { "${ApiErrorCode.INVALID_GAME_STATE}" }
  end
  if redis.call("EXISTS", activeKey) == 0 then return { "${ApiErrorCode.NO_ACTIVE_ITEM}" } end
  if not validLevelOneActiveSlot(activeKey) then
    return { "${ApiErrorCode.INVALID_GAME_STATE}" }
  end
  local lyricId = redis.call("HGET", activeKey, "id")
  local drawnAtMs = tonumber(redis.call("HGET", activeKey, "drawnAtMs"))
  local teamScoreRaw = redis.call("HGET", teamKey, "score")
  if not validInteger(teamScoreRaw, 0) then return { "${ApiErrorCode.INVALID_GAME_STATE}" } end
  local teamScore = tonumber(teamScoreRaw)

  local teamIds = redis.call("SMEMBERS", teamsKey)
  local playerIds = redis.call("SMEMBERS", playersKey)
  local poolIds = {}
  for index = 4, #ARGV, 3 do poolIds[ARGV[index]] = true end
  local poolCount = 0
  for _ in pairs(poolIds) do poolCount = poolCount + 1 end
  if poolCount == 0 or not poolIds[lyricId] then
    return { "${ApiErrorCode.INVALID_GAME_STATE}" }
  end

  local scoresByTeam = {}
  local rostersByTeam = {}
  for _, candidateTeamId in ipairs(teamIds) do
    local candidateTeamKey = gameKey .. ":team:" .. candidateTeamId
    local candidateRosterKey = candidateTeamKey .. ":players"
    if not keyHasType(candidateTeamKey, "hash") or not keyHasType(candidateRosterKey, "set")
      or redis.call("SCARD", candidateRosterKey) ~= 2 then
      return { "${ApiErrorCode.INVALID_GAME_STATE}" }
    end
    local score = redis.call("HGET", candidateTeamKey, "score")
    if not validInteger(score, 0) then return { "${ApiErrorCode.INVALID_GAME_STATE}" } end
    if not levelOneBooleanField(redis.call("HGET", levelOneKey, "passedAny:" .. candidateTeamId))
      or not levelOneBooleanField(redis.call("HGET", levelOneKey, "completionBonus:" .. candidateTeamId)) then
      return { "${ApiErrorCode.INVALID_GAME_STATE}" }
    end
    scoresByTeam[candidateTeamId] = tonumber(score)
    rostersByTeam[candidateTeamId] = redis.call("SMEMBERS", candidateRosterKey)
    for _, rosterPlayerId in ipairs(rostersByTeam[candidateTeamId]) do
      local candidatePlayerKey = gameKey .. ":player:" .. rosterPlayerId
      local candidateAnsweredKey = levelOneKey .. ":player:" .. rosterPlayerId .. ":answered"
      if not keyHasType(candidatePlayerKey, "hash") or not keyHasType(candidateAnsweredKey, "set")
        or redis.call("SISMEMBER", playersKey, rosterPlayerId) ~= 1
        or redis.call("HGET", candidatePlayerKey, "team_id") ~= candidateTeamId then
        return { "${ApiErrorCode.INVALID_GAME_STATE}" }
      end
    end
  end

  local accepted = {}
  for index = 4, #ARGV, 3 do
    local acceptedId = ARGV[index]
    accepted[acceptedId] = accepted[acceptedId] or {}
    table.insert(accepted[acceptedId], { spaced = ARGV[index + 1], compact = ARGV[index + 2] })
  end
  local correct = false
  for _, forms in ipairs(accepted[lyricId] or {}) do
    if submittedSpaced ~= "" and submittedCompact ~= ""
      and (submittedSpaced == forms.spaced or submittedSpaced == forms.compact
        or submittedCompact == forms.spaced or submittedCompact == forms.compact) then
      correct = true
      break
    end
  end

  if not correct then
    return { "${GAME_SCRIPT_RESULT.NO_OP}", "0", "0", tostring(teamScore), "neutral" }
  end

  if redis.call("SISMEMBER", answeredKey, lyricId) == 1 then
    redis.call("DEL", activeKey)
    redis.call("HINCRBY", gameKey, "revision", 1)
    return { "${GAME_SCRIPT_RESULT.SUCCESS}", "0", "0", tostring(teamScore), "neutral" }
  end

  local elapsedSeconds = math.max(0, (nowMs - drawnAtMs) / 1000)
  local award = 75
  local tier = "coral"
  if elapsedSeconds < 5 then award = 150 tier = "gold"
  elseif elapsedSeconds < 10 then award = 125 tier = "teal"
  elseif elapsedSeconds < 15 then award = 105 tier = "lime"
  elseif elapsedSeconds < 20 then award = 100 tier = "neutral"
  elseif elapsedSeconds < 25 then award = 95 tier = "amber"
  elseif elapsedSeconds < 30 then award = 90 tier = "orange"
  end

  local allPlayersComplete = #playerIds > 0
  for _, candidatePlayerId in ipairs(playerIds) do
    local candidateAnsweredKey = levelOneKey .. ":player:" .. candidatePlayerId .. ":answered"
    local already = redis.call("SISMEMBER", candidateAnsweredKey, lyricId) == 1
    local expectedCount = redis.call("SCARD", candidateAnsweredKey)
    if candidatePlayerId == playerId and not already then expectedCount = expectedCount + 1 end
    if expectedCount ~= poolCount then allPlayersComplete = false end
    if allPlayersComplete then
      for candidateLyricId in pairs(poolIds) do
        if not (candidatePlayerId == playerId and candidateLyricId == lyricId)
          and redis.call("SISMEMBER", candidateAnsweredKey, candidateLyricId) ~= 1 then
          allPlayersComplete = false
          break
        end
      end
    end
  end

  local bonusAwards = {}
  if allPlayersComplete then
    for _, candidateTeamId in ipairs(teamIds) do
      if redis.call("HGET", levelOneKey, "passedAny:" .. candidateTeamId) ~= "true"
        and redis.call("HGET", levelOneKey, "completionBonus:" .. candidateTeamId) ~= "true" then
        bonusAwards[candidateTeamId] = true
      end
    end
  end

  redis.call("SADD", answeredKey, lyricId)
  redis.call("DEL", activeKey)
  redis.call("HINCRBY", teamKey, "score", award)
  scoresByTeam[teamId] = scoresByTeam[teamId] + award
  local responseAward = award
  for candidateTeamId in pairs(bonusAwards) do
    redis.call("HINCRBY", gameKey .. ":team:" .. candidateTeamId, "score", 500)
    redis.call("HSET", levelOneKey, "completionBonus:" .. candidateTeamId, "true")
    scoresByTeam[candidateTeamId] = scoresByTeam[candidateTeamId] + 500
    if candidateTeamId == teamId then responseAward = responseAward + 500 end
  end

  if allPlayersComplete then
    redis.call("HSET", levelOneKey, "roundStatus", "level_complete", "completedAt", levelOneIso(nowMs))
  end
  redis.call("HINCRBY", gameKey, "revision", 1)
  return { "${GAME_SCRIPT_RESULT.SUCCESS}", "1", tostring(responseAward), tostring(scoresByTeam[teamId]), tier }
`
