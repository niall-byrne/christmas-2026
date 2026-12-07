import "server-only"
// Atomic Redis scripts for removal-vote actions and caller-specific status.
import { ApiErrorCode } from "@/contracts/game/api/data"
import { gameMutationValidation } from "@/game/api/redis/scripts/mutationValidation"
import { playerRemovalPlan } from "@/game/api/redis/scripts/playerRemovalPlan"
import { GAME_SCRIPT_RESULT } from "@/game/api/redis/scripts/resultCodes"

export const playerRemovalVoteApproveScript = `
  ${gameMutationValidation}
  ${playerRemovalPlan}

  local gameKey = KEYS[1]
  local gamePlayersKey = KEYS[2]
  local playerNamesKey = KEYS[3]
  local targetKey = KEYS[4]
  local voteKey = KEYS[5]
  local approvalsKey = KEYS[6]

  if redis.call("EXISTS", gameKey) == 0 then
    return { "${ApiErrorCode.GAME_NOT_FOUND}" }
  end
  if redis.call("HGET", gameKey, "level") ~= "0" then
    return { "${ApiErrorCode.GAME_NOT_IN_LOBBY}" }
  end
  if redis.call("EXISTS", targetKey) == 0 then
    return { "${ApiErrorCode.PLAYER_NOT_FOUND}" }
  end

  local callerId = ARGV[1]
  local targetId = ARGV[2]
  if callerId == targetId then
    return { "${ApiErrorCode.CANNOT_REMOVE_SELF}" }
  end

  if not keyHasType(gameKey, "hash")
    or not keyHasType(gamePlayersKey, "set")
    or not keyHasType(playerNamesKey, "set")
    or not keyHasType(targetKey, "hash")
    or not keyHasType(voteKey, "hash")
    or not keyHasType(approvalsKey, "set")
    or not revisionCanIncrement(gameKey) then
    return invalidGameState()
  end

  local approvalAlreadyExists =
    redis.call("SISMEMBER", approvalsKey, callerId) == 1
  local plan = playerRemovalPlan(
    gameKey,
    gamePlayersKey,
    playerNamesKey,
    nil,
    targetId,
    callerId,
    true
  )
  if plan.error then
    return { plan.error }
  end
  if plan.err then
    return plan
  end

  if #plan.removals > 0 then
    for _, playerId in ipairs(plan.playerIds) do
      local ready = redis.call("HGET", plan.players[playerId].key, "ready")
      if ready ~= "0" and ready ~= "1" then
        return invalidGameState()
      end
    end
  end

  local vote = plan.votes[targetId]
  local isNewApproval = not approvalAlreadyExists
  if not vote.wasExisting or isNewApproval then
    if not vote.wasExisting then
      redis.call("HSET", voteKey, "target_player_id", targetId)
    end
    redis.call("SADD", approvalsKey, callerId)
    redis.call("EXPIRE", voteKey, 300)
    redis.call("EXPIRE", approvalsKey, 300)
  end

  if #plan.removals > 0 then
    applyPlayerRemovals(
      gameKey,
      gamePlayersKey,
      playerNamesKey,
      plan,
      true
    )
    for _, playerId in ipairs(plan.playerIds) do
      if plan.active[playerId] then
        redis.call("HSET", plan.players[playerId].key, "ready", "0")
      end
    end
    redis.call("HINCRBY", gameKey, "revision", 1)
    return {
      "${GAME_SCRIPT_RESULT.SUCCESS}",
      plan.proposedApprovalCount,
      plan.proposedEligibleCount,
      plan.active[targetId] and "0" or "1",
    }
  end

  return {
    "${GAME_SCRIPT_RESULT.NO_OP}",
    plan.proposedApprovalCount,
    plan.proposedEligibleCount,
  }
`

export const playerRemovalVoteCancelScript = `
  ${gameMutationValidation}

  local gameKey = KEYS[1]
  local voteKey = KEYS[2]
  local approvalsKey = KEYS[3]

  if redis.call("EXISTS", gameKey) == 0 then
    return { "${ApiErrorCode.GAME_NOT_FOUND}" }
  end
  if redis.call("HGET", gameKey, "level") ~= "0" then
    return { "${ApiErrorCode.GAME_NOT_IN_LOBBY}" }
  end

  if not keyHasType(gameKey, "hash")
    or not keyHasType(voteKey, "hash")
    or not keyHasType(approvalsKey, "set") then
    return invalidGameState()
  end

  local voteExists = redis.call("EXISTS", voteKey) == 1
  local approvalsExist = redis.call("EXISTS", approvalsKey) == 1
  if voteExists and (
    redis.call("HGET", voteKey, "target_player_id") ~= ARGV[2]
    or redis.call("TTL", voteKey) < 0
    or not approvalsExist
    or redis.call("TTL", approvalsKey) < 0
  ) then
    return invalidGameState()
  end
  if not voteExists and approvalsExist then
    return invalidGameState()
  end

  if voteExists then
    redis.call("SREM", approvalsKey, ARGV[1])
    if redis.call("SCARD", approvalsKey) == 0 then
      redis.call("DEL", voteKey, approvalsKey)
    end
  end
  return {
    "${GAME_SCRIPT_RESULT.NO_OP}",
    redis.call("EXISTS", voteKey) == 1 and "1" or "0",
  }
`

export const playerRemovalVoteStatusScript = `
  ${gameMutationValidation}

  local gameKey = KEYS[1]
  local gamePlayersKey = KEYS[2]
  local callerKey = KEYS[3]
  local targetKey = KEYS[4]
  local voteKey = KEYS[5]
  local approvalsKey = KEYS[6]

  if redis.call("EXISTS", gameKey) == 0 then
    return { "${ApiErrorCode.GAME_NOT_FOUND}" }
  end
  if not keyHasType(gameKey, "hash")
    or not keyHasType(gamePlayersKey, "set")
    or not keyHasType(callerKey, "hash")
    or not keyHasType(targetKey, "hash")
    or not keyHasType(voteKey, "hash")
    or not keyHasType(approvalsKey, "set") then
    return invalidGameState()
  end

  local level = redis.call("HGET", gameKey, "level")
  if not level then
    return invalidGameState()
  end
  if level ~= "0" then
    return { "${ApiErrorCode.GAME_NOT_IN_LOBBY}" }
  end

  local callerId = ARGV[1]
  local targetId = ARGV[2]
  if redis.call("EXISTS", callerKey) == 0
    or redis.call("SISMEMBER", gamePlayersKey, callerId) ~= 1 then
    return { "${ApiErrorCode.UNAUTHORIZED}" }
  end
  if redis.call("EXISTS", targetKey) == 0
    or redis.call("SISMEMBER", gamePlayersKey, targetId) ~= 1 then
    return { "${ApiErrorCode.PLAYER_NOT_FOUND}" }
  end

  local voteExists = redis.call("EXISTS", voteKey) == 1
  local approvalsExist = redis.call("EXISTS", approvalsKey) == 1
  if not voteExists and not approvalsExist then
    return { "${GAME_SCRIPT_RESULT.SUCCESS}", "0", "0" }
  end
  if not voteExists or not approvalsExist
    or redis.call("HGET", voteKey, "target_player_id") ~= targetId
    or redis.call("TTL", voteKey) < 0
    or redis.call("TTL", approvalsKey) < 0 then
    return invalidGameState()
  end

  local approved = redis.call("SISMEMBER", approvalsKey, callerId) == 1
  return {
    "${GAME_SCRIPT_RESULT.SUCCESS}",
    "1",
    approved and "1" or "0",
  }
`
