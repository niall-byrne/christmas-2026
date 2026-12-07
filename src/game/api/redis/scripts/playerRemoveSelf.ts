import "server-only"
import { ApiErrorCode } from "@/contracts/game/api/data"
import { gameMutationValidation } from "@/game/api/redis/scripts/mutationValidation"
import { playerRemovalPlan } from "@/game/api/redis/scripts/playerRemovalPlan"
import { GAME_SCRIPT_RESULT } from "@/game/api/redis/scripts/resultCodes"

export const playerRemoveSelfScript = `
  ${gameMutationValidation}
  ${playerRemovalPlan}

  local gameKey = KEYS[1]
  local gamePlayersKey = KEYS[2]
  local playerNamesKey = KEYS[3]
  local playerKey = KEYS[4]

  if redis.call("EXISTS", gameKey) == 0 then
    return { "${ApiErrorCode.GAME_NOT_FOUND}" }
  end
  if redis.call("HGET", gameKey, "level") ~= "0" then
    return { "${ApiErrorCode.GAME_NOT_IN_LOBBY}" }
  end
  if redis.call("EXISTS", playerKey) == 0 then
    return { "${ApiErrorCode.PLAYER_NOT_FOUND}" }
  end
  if not keyHasType(gameKey, "hash")
    or not keyHasType(gamePlayersKey, "set")
    or not keyHasType(playerNamesKey, "set")
    or not keyHasType(playerKey, "hash")
    or not revisionCanIncrement(gameKey) then
    return invalidGameState()
  end
  local playerId = ARGV[1]
  local plan = playerRemovalPlan(
    gameKey,
    gamePlayersKey,
    playerNamesKey,
    playerId,
    nil,
    nil,
    true
  )
  if plan.error then
    return { plan.error }
  end
  if plan.err then
    return plan
  end

  local resetReadiness = #plan.removals > 0
  if resetReadiness then
    for _, remainingPlayerId in ipairs(plan.playerIds) do
      local ready =
        redis.call("HGET", plan.players[remainingPlayerId].key, "ready")
      if ready ~= "0" and ready ~= "1" then
        return invalidGameState()
      end
    end
  end

  local playerName = plan.players[playerId].name
  applyPlayerRemovals(
    gameKey,
    gamePlayersKey,
    playerNamesKey,
    plan,
    true
  )
  if resetReadiness then
    for _, remainingPlayerId in ipairs(plan.playerIds) do
      if plan.active[remainingPlayerId] then
        redis.call("HSET", plan.players[remainingPlayerId].key, "ready", "0")
      end
    end
  end
  redis.call("HINCRBY", gameKey, "revision", 1)
  return { "${GAME_SCRIPT_RESULT.SUCCESS}", playerName }
`
