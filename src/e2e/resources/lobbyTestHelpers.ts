import type { APIRequestContext } from "@playwright/test"
import {
  createPlayerApiContext,
  type PlaywrightTestHost,
} from "@/e2e/resources/api"
import { TEST_FIXTURES } from "@/e2e/resources/fixtures"
import { gameSessionCreate } from "@/e2e/resources/games"
import { playerClaim } from "@/e2e/resources/players"
import {
  createTestRedisClient,
  subscribeToGameStateEvents,
} from "@/e2e/resources/redis"
import { redisKeys } from "@/game/api/redis/redisKeys"

export const LOBBY_TEST_GAMES = {
  fourPlayers: {
    ...TEST_FIXTURES.game,
    cards: [
      ...TEST_FIXTURES.game.cards,
      { recipient: "Cara", identifier: "card-cara" },
      { recipient: "Dan", identifier: "card-dan" },
    ],
  },
  threePlayers: {
    ...TEST_FIXTURES.game,
    cards: [
      ...TEST_FIXTURES.game.cards,
      { recipient: "Cara", identifier: "card-cara" },
    ],
  },
}

export type LobbyPlayerReadiness = "ready" | "not-ready" | "invalid" | "missing"

export function createLobbyTestHelpers() {
  const sessions: APIRequestContext[] = []
  const redisClients: ReturnType<typeof createTestRedisClient>[] = []
  const subscribers: Awaited<ReturnType<typeof subscribeToGameStateEvents>>[] =
    []

  function track(session: APIRequestContext) {
    sessions.push(session)
    return session
  }

  function createTrackedRedisClient() {
    const client = createTestRedisClient()
    redisClients.push(client)
    return client
  }

  function createStateInspector() {
    const redis = createTrackedRedisClient()

    return {
      async gameProgress(gameId: string) {
        const record = await redis.hgetall(redisKeys.game(gameId))
        const level = Number(record.level)
        const revision = Number(record.revision)
        if (!Number.isSafeInteger(level) || !Number.isSafeInteger(revision)) {
          throw new Error("Expected valid game level and revision")
        }
        return { level, revision }
      },
      async player(gameId: string, playerId: string) {
        const key = redisKeys.gamePlayer(gameId, playerId)
        const [record, registered] = await Promise.all([
          redis.hgetall(key),
          redis.sismember(redisKeys.players(gameId), playerId),
        ])
        return {
          exists: Object.keys(record).length > 0,
          registered: registered === 1,
          readiness:
            record.ready === "1"
              ? "ready"
              : record.ready === "0"
                ? "not-ready"
                : record.ready === undefined
                  ? "missing"
                  : "invalid",
        }
      },
      async setPlayerReadiness(
        gameId: string,
        playerId: string,
        readiness: Exclude<LobbyPlayerReadiness, "missing">
      ) {
        await redis.hset(
          redisKeys.gamePlayer(gameId, playerId),
          "ready",
          readiness === "ready"
            ? "1"
            : readiness === "not-ready"
              ? "0"
              : "invalid"
        )
      },
      async removePlayerName(gameId: string, playerId: string) {
        await redis.hdel(redisKeys.gamePlayer(gameId, playerId), "name")
      },
      async removeGameRecord(gameId: string) {
        await redis.del(redisKeys.game(gameId))
      },
      async corruptTeamRegistry(gameId: string) {
        const key = redisKeys.teams(gameId)
        await redis.del(key)
        await redis.set(key, TEST_FIXTURES.redis.wrongTypeValue)
      },
      async addTeamMember(gameId: string, teamId: string, playerId: string) {
        await redis.sadd(redisKeys.teamPlayers(gameId, teamId), playerId)
      },
      async team(gameId: string, teamId: string) {
        const teamKey = redisKeys.team(gameId, teamId)
        const [record, members, registered] = await Promise.all([
          redis.hgetall(teamKey),
          redis.smembers(redisKeys.teamPlayers(gameId, teamId)),
          redis.sismember(redisKeys.teams(gameId), teamId),
        ])
        const [nameReserved, colorReserved] = await Promise.all([
          record.normalized_name
            ? redis.sismember(
                redisKeys.teamNames(gameId),
                record.normalized_name
              )
            : 0,
          record.color
            ? redis.sismember(
                redisKeys.teamColors(gameId),
                record.color.toLowerCase()
              )
            : 0,
        ])

        return {
          exists: (await redis.exists(teamKey)) === 1,
          members,
          registered: registered === 1,
          nameReserved: nameReserved === 1,
          colorReserved: colorReserved === 1,
        }
      },
      async setLegacyTeamName(
        gameId: string,
        teamId: string,
        legacyName: string,
        canonicalName: string
      ) {
        const teamKey = redisKeys.team(gameId, teamId)
        const teamNamesKey = redisKeys.teamNames(gameId)
        const teamRecord = await redis.hgetall(teamKey)
        if (teamRecord.normalized_name) {
          await redis.srem(teamNamesKey, teamRecord.normalized_name)
        }
        await redis.hset(teamKey, "name", legacyName)
        await redis.hdel(teamKey, "normalized_name")
        await redis.sadd(teamNamesKey, canonicalName)
      },
      async removalVote(gameId: string, targetPlayerId: string) {
        const voteKey = redisKeys.removePlayerVote(gameId, targetPlayerId)
        const approvalsKey = redisKeys.removePlayerVoteApprovals(
          gameId,
          targetPlayerId
        )
        const [voteExists, approvalIds, approvalsExist, voteTtl, approvalsTtl] =
          await Promise.all([
            redis.exists(voteKey),
            redis.smembers(approvalsKey),
            redis.exists(approvalsKey),
            redis.ttl(voteKey),
            redis.ttl(approvalsKey),
          ])

        return {
          exists: voteExists === 1,
          approvalIds,
          approvalsExist: approvalsExist === 1,
          voteTtl,
          approvalsTtl,
        }
      },
      async setRemovalVoteTtl(
        gameId: string,
        targetPlayerId: string,
        seconds: number
      ) {
        await Promise.all([
          redis.expire(
            redisKeys.removePlayerVote(gameId, targetPlayerId),
            seconds
          ),
          redis.expire(
            redisKeys.removePlayerVoteApprovals(gameId, targetPlayerId),
            seconds
          ),
        ])
      },
      async corruptRemovalVoteApprovals(
        gameId: string,
        targetPlayerId: string
      ) {
        const approvalsKey = redisKeys.removePlayerVoteApprovals(
          gameId,
          targetPlayerId
        )
        await redis.del(approvalsKey)
        await redis.set(approvalsKey, TEST_FIXTURES.redis.wrongTypeValue)
      },
    }
  }

  async function createTrackedSubscriber(gameId: string) {
    const subscriber = await subscribeToGameStateEvents(gameId)
    subscribers.push(subscriber)
    return subscriber
  }

  async function createPlayerSessions(
    playwright: PlaywrightTestHost,
    roomSession: APIRequestContext,
    count: number
  ) {
    return Promise.all(
      Array.from({ length: count }, async () =>
        track(await createPlayerApiContext(playwright, roomSession))
      )
    )
  }

  async function claimPlayers(
    playerSessions: APIRequestContext[],
    gameId: string,
    names: string[]
  ) {
    return Promise.all(
      names.map((name, index) =>
        playerClaim(playerSessions[index]!, gameId, name)
      )
    )
  }

  async function claimNamedPlayers(
    playerSessions: APIRequestContext[],
    gameId: string,
    names: string[]
  ) {
    const players = await claimPlayers(playerSessions, gameId, names)
    return Object.fromEntries(
      names.map((name, index) => [name, players[index]!.playerId])
    )
  }

  async function createFourPlayerVoteScenario(playwright: PlaywrightTestHost) {
    const fixture = await gameSessionCreate(
      playwright,
      LOBBY_TEST_GAMES.fourPlayers
    )
    const gameId = fixture.gameId
    const roomSession = track(fixture.session)
    const [targetSession, callerSession, anotherSession, fourthSession] =
      await createPlayerSessions(playwright, roomSession, 4)
    const [target, , another] = await claimPlayers(
      [targetSession!, callerSession!, anotherSession!, fourthSession!],
      gameId,
      ["Alice", "Bob", "Cara", "Dan"]
    )

    return {
      gameId,
      roomSession,
      targetSession: targetSession!,
      callerSession: callerSession!,
      anotherSession: anotherSession!,
      fourthSession: fourthSession!,
      targetPlayerId: target!.playerId,
      anotherPlayerId: another!.playerId,
    }
  }

  async function dispose() {
    await Promise.all([
      ...sessions.splice(0).map((session) => session.dispose()),
      ...redisClients.splice(0).map((client) => client.quit()),
      ...subscribers.splice(0).map((subscriber) => subscriber.close()),
    ])
  }

  return {
    track,
    createStateInspector,
    createTrackedSubscriber,
    createPlayerSessions,
    claimPlayers,
    claimNamedPlayers,
    createFourPlayerVoteScenario,
    dispose,
  }
}
