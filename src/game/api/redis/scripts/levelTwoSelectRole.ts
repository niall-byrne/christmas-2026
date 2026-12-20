import "server-only"
import { ApiErrorCode } from "@/contracts/game/api/data/error"
import { gameMutationValidation } from "@/game/api/redis/scripts/mutationValidation"
import { levelTwoClock } from "@/game/api/redis/scripts/levelTwoClock"
import { levelTwoValidation } from "@/game/api/redis/scripts/levelTwoValidation"
import { GAME_SCRIPT_RESULT } from "@/game/api/redis/scripts/resultCodes"

export const levelTwoSelectRoleScript = `
  ${gameMutationValidation}
  ${levelTwoClock}
  ${levelTwoValidation}

  local gameKey = KEYS[1]
  local playerKey = KEYS[2]
  local playersKey = KEYS[3]
  local teamsKey = KEYS[4]
  local levelTwoKey = KEYS[5]
  local playerId = ARGV[1]
  local action = ARGV[2]
  local role = ARGV[3]

  if redis.call("EXISTS", gameKey) == 0 then return { "${ApiErrorCode.GAME_NOT_FOUND}" } end
  if redis.call("HGET", gameKey, "level") ~= "2" then return { "${ApiErrorCode.ROUND_INACTIVE}" } end
  if not keyHasType(gameKey, "hash") or not revisionCanIncrement(gameKey)
    or not keyHasType(levelTwoKey, "hash") or redis.call("EXISTS", levelTwoKey) == 0
    or not keyHasType(playersKey, "set") or not keyHasType(teamsKey, "set") then
    return { "${ApiErrorCode.INVALID_GAME_STATE}" }
  end

  local status, startedMs, endsMs = levelTwoPhaseState(levelTwoKey)
  if not status then return { "${ApiErrorCode.INVALID_GAME_STATE}" } end
  for _, teamId in ipairs(redis.call("SMEMBERS", teamsKey)) do
    local existingTeamKey = levelTwoKey .. ":team:" .. teamId
    local existingTeamPlayersKey = gameKey .. ":team:" .. teamId .. ":players"
    if not keyHasType(existingTeamPlayersKey, "set")
      or redis.call("TYPE", existingTeamKey).ok ~= "hash"
      or not levelTwoTeamValid(existingTeamKey) then
      return { "${ApiErrorCode.INVALID_GAME_STATE}" }
    end
  end

  if redis.call("EXISTS", playerKey) == 0
    or redis.call("SISMEMBER", playersKey, playerId) ~= 1
    or not keyHasType(playerKey, "hash") then
    return { "${ApiErrorCode.PLAYER_NOT_FOUND}" }
  end
  local teamId = redis.call("HGET", playerKey, "team_id")
  if not teamId or redis.call("SISMEMBER", teamsKey, teamId) ~= 1 then
    return { "${ApiErrorCode.PLAYER_NOT_ASSIGNED}" }
  end
  local teamPlayersKey = gameKey .. ":team:" .. teamId .. ":players"
  if redis.call("SISMEMBER", teamPlayersKey, playerId) ~= 1 then
    return { "${ApiErrorCode.PLAYER_NOT_ASSIGNED}" }
  end
  local teamKey = levelTwoKey .. ":team:" .. teamId
  if action ~= "delete" and action ~= "post" then
    return { "${ApiErrorCode.INVALID_REQUEST}" }
  end
  if action == "post" and role ~= "planter" and role ~= "decorator" then
    return { "${ApiErrorCode.INVALID_REQUEST}" }
  end

  local statusBeforeCountdownNormalization = status
  status, startedMs, endsMs = normalizeLevelTwoCountdown(gameKey, levelTwoKey, status, startedMs, endsMs, false)
  if statusBeforeCountdownNormalization == "level_countdown" and status == "level_complete" then
    return { "${GAME_SCRIPT_RESULT.SUCCESS}", "${ApiErrorCode.ROUND_EXPIRED}" }
  end
  if statusBeforeCountdownNormalization == "level_countdown" and status == "level_in_progress" then
    for _, registeredPlayerId in ipairs(redis.call("SMEMBERS", playersKey)) do
      redis.call("HSET", levelTwoKey, "readiness:" .. registeredPlayerId, "false")
    end
    redis.call("DEL", levelTwoKey .. ":ready")
    redis.call("HINCRBY", gameKey, "revision", 1)
    return { "${GAME_SCRIPT_RESULT.SUCCESS}", "${ApiErrorCode.ROUND_INACTIVE}" }
  end
  if status ~= "level_instructions" then
    return { "${ApiErrorCode.ROUND_INACTIVE}" }
  end

  local mutationResult = "${GAME_SCRIPT_RESULT.NO_OP}"

  if action == "delete" then
    local planter = redis.call("HGET", teamKey, "planterPlayerId")
    local decorator = redis.call("HGET", teamKey, "decoratorPlayerId")
    local held = false
    if planter == playerId then
      redis.call("HSET", teamKey, "planterPlayerId", "")
      held = true
    end
    if decorator == playerId then
      redis.call("HSET", teamKey, "decoratorPlayerId", "")
      held = true
    end
    if held then
      mutationResult = "${GAME_SCRIPT_RESULT.SUCCESS}"
      redis.call("HSET", levelTwoKey, "readiness:" .. playerId, "false")
      redis.call("SREM", levelTwoKey .. ":ready", playerId)
      redis.call("HINCRBY", gameKey, "revision", 1)
    end
  elseif action == "post" then
    local requestedField = role == "planter" and "planterPlayerId" or "decoratorPlayerId"
    local otherField = role == "planter" and "decoratorPlayerId" or "planterPlayerId"
    local holder = redis.call("HGET", teamKey, requestedField)
    if holder and holder ~= "" then
      if holder ~= playerId then
        return { "${ApiErrorCode.SLOT_OCCUPIED}" }
      end
      mutationResult = "${GAME_SCRIPT_RESULT.NO_OP}"
    else
      if redis.call("HGET", teamKey, otherField) == playerId then
        redis.call("HSET", teamKey, otherField, "")
      end
      redis.call("HSET", teamKey, requestedField, playerId)
      redis.call("HINCRBY", gameKey, "revision", 1)
      mutationResult = "${GAME_SCRIPT_RESULT.SUCCESS}"
    end
  end

  local readiness = {}
  for _, registeredPlayerId in ipairs(redis.call("SMEMBERS", playersKey)) do
    local ready = redis.call("HGET", levelTwoKey, "readiness:" .. registeredPlayerId) == "true"
    table.insert(readiness, registeredPlayerId .. "=" .. (ready and "1" or "100"))
  end

  local teamsById = {}
  for _, teamId in ipairs(redis.call("SMEMBERS", teamsKey)) do
    local teamStateKey = levelTwoKey .. ":team:" .. teamId
    local hungOk, hung = pcall(cjson.decode, redis.call("HGET", teamStateKey, "hungOrnaments") or "[]")
    local dropOk, drops = pcall(cjson.decode, redis.call("HGET", teamStateKey, "activeDrops") or "[]")
    if not hungOk or not dropOk then return { "${ApiErrorCode.INVALID_GAME_STATE}" } end
    teamsById[teamId] = {
      planterPlayerId = levelTwoNullable(redis.call("HGET", teamStateKey, "planterPlayerId")),
      decoratorPlayerId = levelTwoNullable(redis.call("HGET", teamStateKey, "decoratorPlayerId")),
      levelTwoPoints = tonumber(redis.call("HGET", teamStateKey, "levelTwoPoints") or "100"),
      remainingExpensiveOrnaments = tonumber(redis.call("HGET", teamStateKey, "remainingExpensiveOrnaments") or "100"),
      lastDropAt = levelTwoNullable(redis.call("HGET", teamStateKey, "lastDropAt")),
      tree = {
        positionX = tonumber(redis.call("HGET", teamStateKey, "treePositionX") or "100"),
        mode = redis.call("HGET", teamStateKey, "treeMode") or "idle",
        plantReadyAt = levelTwoNullable(redis.call("HGET", teamStateKey, "treePlantReadyAt")),
        stationarySince = levelTwoNullable(redis.call("HGET", teamStateKey, "treeStationarySince")),
        tackledUntil = levelTwoNullable(redis.call("HGET", teamStateKey, "treeTackledUntil")),
        lastMovedAt = levelTwoNullable(redis.call("HGET", teamStateKey, "treeLastMovedAt")),
        lastUpdatedAt = levelTwoNullable(redis.call("HGET", teamStateKey, "treeLastUpdatedAt"))
      },
      dog = {
        status = redis.call("HGET", teamStateKey, "dogStatus") or "hidden",
        positionX = tonumber(redis.call("HGET", teamStateKey, "dogPositionX") or "100"),
        spawnedAt = levelTwoNullable(redis.call("HGET", teamStateKey, "dogSpawnedAt")),
        lastUpdatedAt = levelTwoNullable(redis.call("HGET", teamStateKey, "dogLastUpdatedAt"))
      },
      hungOrnaments = hung,
      activeDrops = drops
    }
  end

  return {
    mutationResult,
    redis.call("HGET", levelTwoKey, "roundStatus") or "level_instructions",
    redis.call("HGET", levelTwoKey, "roundStartedAt") or "",
    redis.call("HGET", levelTwoKey, "roundEndsAt") or "",
    redis.call("HGET", levelTwoKey, "completedAt") or "",
    cjson.encode(readiness),
    cjson.encode(teamsById)
  }
`
