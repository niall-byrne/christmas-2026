export const completionExpiration = `
  local function expireGameCompletion(gameKey, ttlSeconds, teamPrefix, teamPlayersSuffix, teamsKey, playersKey)
    for keyIndex = 1, #KEYS do
      redis.call("EXPIRE", KEYS[keyIndex], ttlSeconds)
    end

    local levelOneKey = gameKey .. ":level:1"
    local levelTwoKey = gameKey .. ":level:2"
    redis.call("EXPIRE", levelOneKey, ttlSeconds)
    redis.call("EXPIRE", levelOneKey .. ":ready", ttlSeconds)
    redis.call("EXPIRE", levelOneKey .. ":done", ttlSeconds)
    redis.call("EXPIRE", levelTwoKey, ttlSeconds)
    redis.call("EXPIRE", levelTwoKey .. ":ready", ttlSeconds)
    redis.call("EXPIRE", levelTwoKey .. ":done", ttlSeconds)

    if teamsKey and redis.call("TYPE", teamsKey).ok == "set" then
      for _, teamId in ipairs(redis.call("SMEMBERS", teamsKey)) do
        local teamKey = teamPrefix .. teamId
        redis.call("EXPIRE", teamKey, ttlSeconds)
        redis.call("EXPIRE", teamKey .. teamPlayersSuffix, ttlSeconds)
        redis.call("EXPIRE", levelOneKey .. ":team:" .. teamId .. ":passed", ttlSeconds)
        redis.call("EXPIRE", levelTwoKey .. ":team:" .. teamId, ttlSeconds)
      end
    end

    if playersKey and redis.call("TYPE", playersKey).ok == "set" then
      for _, playerId in ipairs(redis.call("SMEMBERS", playersKey)) do
        redis.call("EXPIRE", gameKey .. ":player:" .. playerId, ttlSeconds)
        local playerLevelKey = levelOneKey .. ":player:" .. playerId
        redis.call("EXPIRE", playerLevelKey .. ":active", ttlSeconds)
        redis.call("EXPIRE", playerLevelKey .. ":queue", ttlSeconds)
        redis.call("EXPIRE", playerLevelKey .. ":answered", ttlSeconds)
        redis.call("EXPIRE", playerLevelKey .. ":permutation", ttlSeconds)
        redis.call("DEL",
          gameKey .. ":remove-vote:" .. playerId,
          gameKey .. ":remove-vote:" .. playerId .. ":approvals")
      end
    end
  end
`
