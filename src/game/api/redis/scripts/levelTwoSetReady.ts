import "server-only"
import { ApiErrorCode } from "@/contracts/game/api/data/error"
import { LEVEL_TWO_TUNING } from "@/contracts/game/api/data/levelTwo"
import { gameMutationValidation } from "@/game/api/redis/scripts/mutationValidation"
import { levelTwoClock } from "@/game/api/redis/scripts/levelTwoClock"
import { levelTwoValidation } from "@/game/api/redis/scripts/levelTwoValidation"
import { GAME_SCRIPT_RESULT } from "@/game/api/redis/scripts/resultCodes"

export const levelTwoSetReadyScript = `
  ${gameMutationValidation}
  ${levelTwoClock}
  ${levelTwoValidation}

  local gameKey = KEYS[1]
  local playerKey = KEYS[2]
  local playersKey = KEYS[3]
  local teamsKey = KEYS[4]
  local levelTwoKey = KEYS[5]
  local readyKey = KEYS[6]
  local playerId = ARGV[1]
  local readyAction = ARGV[2]

  if redis.call("EXISTS", gameKey) == 0 then return { "${ApiErrorCode.GAME_NOT_FOUND}" } end
  if redis.call("HGET", gameKey, "level") ~= "2" then return { "${ApiErrorCode.ROUND_INACTIVE}" } end
  if not keyHasType(gameKey, "hash") or not revisionCanIncrement(gameKey)
    or not keyHasType(levelTwoKey, "hash") or redis.call("EXISTS", levelTwoKey) == 0
    or not keyHasType(playersKey, "set") or not keyHasType(teamsKey, "set")
    or not keyHasType(readyKey, "set") then
    return { "${ApiErrorCode.INVALID_GAME_STATE}" }
  end

  local status, startedMs, endsMs = levelTwoPhaseState(levelTwoKey)
  if not status then return { "${ApiErrorCode.INVALID_GAME_STATE}" } end

  for _, teamId in ipairs(redis.call("SMEMBERS", teamsKey)) do
    local teamKey = levelTwoKey .. ":team:" .. teamId
    local teamPlayersKey = gameKey .. ":team:" .. teamId .. ":players"
    if not keyHasType(teamPlayersKey, "set")
      or redis.call("TYPE", teamKey).ok ~= "hash"
      or not levelTwoTeamValid(teamKey) then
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
  local callerTeamPlayersKey = gameKey .. ":team:" .. teamId .. ":players"
  if redis.call("SISMEMBER", callerTeamPlayersKey, playerId) ~= 1 then
    return { "${ApiErrorCode.INVALID_GAME_STATE}" }
  end
  for _, registeredPlayerId in ipairs(redis.call("SMEMBERS", playersKey)) do
    local registeredReadiness = redis.call("HGET", levelTwoKey, "readiness:" .. registeredPlayerId)
    if registeredReadiness ~= "true" and registeredReadiness ~= "false" then
      return { "${ApiErrorCode.INVALID_GAME_STATE}" }
    end
  end

  if readyAction ~= "0" and readyAction ~= "1" then
    return { "${ApiErrorCode.INVALID_REQUEST}" }
  end

  local statusBeforeCountdown = status
  status, startedMs, endsMs = normalizeLevelTwoCountdown(gameKey, levelTwoKey, status, startedMs, endsMs, true)

  if statusBeforeCountdown == "level_countdown" and status == "level_complete" then
    return { "${GAME_SCRIPT_RESULT.SUCCESS}", "${ApiErrorCode.ROUND_EXPIRED}" }
  end
  if statusBeforeCountdown == "level_countdown" and status == "level_in_progress" then
    if readyAction == "0" then
      return { "${GAME_SCRIPT_RESULT.SUCCESS}", "${ApiErrorCode.ROUND_INACTIVE}" }
    end

    local readiness = {}
    for _, registeredPlayerId in ipairs(redis.call("SMEMBERS", playersKey)) do
      redis.call("HSET", levelTwoKey, "readiness:" .. registeredPlayerId, "false")
      table.insert(readiness, registeredPlayerId .. "=0")
    end
    redis.call("DEL", readyKey)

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
      "${GAME_SCRIPT_RESULT.SUCCESS}",
      "level_in_progress",
      redis.call("HGET", levelTwoKey, "roundStartedAt"),
      redis.call("HGET", levelTwoKey, "roundEndsAt"),
      redis.call("HGET", levelTwoKey, "completedAt") or "",
      cjson.encode(readiness),
      cjson.encode(teamsById),
      readyAction
    }
  elseif status == "level_in_progress" or status == "level_complete" then
    return { "${ApiErrorCode.ROUND_INACTIVE}" }
  elseif status ~= "level_instructions" and status ~= "level_countdown" then
    return { "${ApiErrorCode.ROUND_INACTIVE}" }
  end

  local mutationResult = "${GAME_SCRIPT_RESULT.NO_OP}"

  if readyAction == "1" and status == "level_countdown" then
    -- POST-ready during an existing countdown is an idempotent no-op.
  elseif readyAction == "0" then
    if status == "level_countdown" then
      redis.call("DEL", readyKey)
      redis.call("HSET", levelTwoKey,
        "roundStatus", "level_instructions",
        "roundStartedAt", "",
        "roundEndsAt", "",
        "completedAt", "")
      for _, registeredPlayerId in ipairs(redis.call("SMEMBERS", playersKey)) do
        redis.call("HSET", levelTwoKey, "readiness:" .. registeredPlayerId, "false")
      end
      redis.call("HINCRBY", gameKey, "revision", 1)
      mutationResult = "${GAME_SCRIPT_RESULT.SUCCESS}"
    else
      local current = redis.call("HGET", levelTwoKey, "readiness:" .. playerId)
      if current == "true" then
        redis.call("HSET", levelTwoKey, "readiness:" .. playerId, "false")
        redis.call("SREM", readyKey, playerId)
        redis.call("HINCRBY", gameKey, "revision", 1)
        mutationResult = "${GAME_SCRIPT_RESULT.SUCCESS}"
      end
    end
  else
    local current = redis.call("HGET", levelTwoKey, "readiness:" .. playerId)

    local allTeamsReady = true
    for _, teamMemberId in ipairs(redis.call("SMEMBERS", teamsKey)) do
      local teamKey = levelTwoKey .. ":team:" .. teamMemberId
      local teamPlayersKey = gameKey .. ":team:" .. teamMemberId .. ":players"
      if redis.call("SCARD", teamPlayersKey) ~= 2 then
        allTeamsReady = false
      end
      local planter = redis.call("HGET", teamKey, "planterPlayerId")
      local decorator = redis.call("HGET", teamKey, "decoratorPlayerId")
      if not planter or planter == "" or not decorator or decorator == ""
        or planter == decorator then
        allTeamsReady = false
      end
      for _, rolePlayerId in ipairs({planter, decorator}) do
        if rolePlayerId and rolePlayerId ~= ""
          and redis.call("SISMEMBER", teamPlayersKey, rolePlayerId) ~= 1 then
          allTeamsReady = false
        end
      end
    end

    if not allTeamsReady then
      return { "${ApiErrorCode.TEAM_NOT_READY}" }
    end

    if current ~= "true" then
      redis.call("HSET", levelTwoKey, "readiness:" .. playerId, "true")
      redis.call("SADD", readyKey, playerId)
      local gameTtlMs = redis.call("PTTL", gameKey)
      if gameTtlMs > 0 then
        redis.call("PEXPIRE", readyKey, gameTtlMs)
      end
      mutationResult = "${GAME_SCRIPT_RESULT.SUCCESS}"
    end

    for _, registeredPlayerId in ipairs(redis.call("SMEMBERS", playersKey)) do
      if redis.call("HGET", levelTwoKey, "readiness:" .. registeredPlayerId) ~= "true" then
        allTeamsReady = false
      end
    end

    if allTeamsReady then
      local nowMs = levelTwoNow()
      local nowIso = levelTwoIso(nowMs)
      local endsIso = levelTwoIso(nowMs + ${LEVEL_TWO_TUNING.countdownDurationMs})
      redis.call("HSET", levelTwoKey,
        "roundStatus", "level_countdown",
        "roundStartedAt", nowIso,
        "roundEndsAt", endsIso,
        "completedAt", "")

      for _, teamMemberId in ipairs(redis.call("SMEMBERS", teamsKey)) do
        local teamKey = levelTwoKey .. ":team:" .. teamMemberId
        redis.call("HSET", teamKey,
          "levelTwoPoints", "0",
          "remainingExpensiveOrnaments", "${LEVEL_TWO_TUNING.startingExpensiveOrnaments}",
          "lastDropAt", "",
          "treePositionX", "${LEVEL_TWO_TUNING.laneMinX}",
          "treeMode", "idle",
          "treePlantReadyAt", "",
          "treeStationarySince", "",
          "treeTackledUntil", "",
          "treeLastMovedAt", "",
          "treeLastUpdatedAt", nowIso,
          "treeSyncGraceRemaining", "${LEVEL_TWO_TUNING.positionGracePxOrLanePct}",
          "dogStatus", "hidden",
          "dogPositionX", "${LEVEL_TWO_TUNING.laneMaxX}",
          "dogSpawnedAt", "",
          "dogLastUpdatedAt", nowIso,
          "dogSyncGraceRemaining", "${LEVEL_TWO_TUNING.positionGracePxOrLanePct}",
          "hungOrnaments", "[]",
          "activeDrops", "[]")
      end

      for _, registeredPlayerId in ipairs(redis.call("SMEMBERS", playersKey)) do
        redis.call("HSET", levelTwoKey, "readiness:" .. registeredPlayerId, "false")
      end
      redis.call("DEL", readyKey)
      redis.call("HINCRBY", gameKey, "revision", 1)
      mutationResult = "${GAME_SCRIPT_RESULT.SUCCESS}"
    elseif mutationResult == "${GAME_SCRIPT_RESULT.SUCCESS}" then
      redis.call("HINCRBY", gameKey, "revision", 1)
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
    redis.call("HGET", levelTwoKey, "roundStartedAt"),
    redis.call("HGET", levelTwoKey, "roundEndsAt"),
    redis.call("HGET", levelTwoKey, "completedAt") or "",
    cjson.encode(readiness),
    cjson.encode(teamsById),
    readyAction
  }
`
