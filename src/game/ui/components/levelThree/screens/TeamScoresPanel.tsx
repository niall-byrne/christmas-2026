import type { GameReadResponse } from "@/contracts/game/api/data/game"
import { levelThreeCopy } from "@/game/ui/strings/levelThree"

export function TeamScoresPanel({ snapshot }: { snapshot: GameReadResponse }) {
  if (snapshot.game.currentLevel !== 3) return null

  return (
    <section aria-labelledby="team-scores-heading">
      <h2 id="team-scores-heading" className="text-2xl font-black">
        {levelThreeCopy.teamScoresTitle}
      </h2>
      <ol className="mt-4 space-y-4">
        {snapshot.game.completion.teamStandings.map((standing) => {
          const roster = snapshot.players.filter(
            (player) => player.teamId === standing.teamId
          )
          return (
            <li key={standing.teamId} className="rounded-lg border-2 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  {standing.isWinner && (
                    <img
                      src="/images/Asset-Level3-Trophy-Scaled.png"
                      alt=""
                      aria-hidden="true"
                      className="h-16 w-12 object-contain"
                    />
                  )}
                  <h3 className="text-xl font-black">{standing.name}</h3>
                </div>
                <span className="rounded-lg border-2 px-3 py-2 font-black">
                  {standing.isWinner
                    ? levelThreeCopy.winnerRank(standing.rank)
                    : levelThreeCopy.rank(standing.rank)}
                  {" · "}
                  {levelThreeCopy.points(standing.score)}
                </span>
              </div>
              {roster.length > 0 ? (
                <ul
                  aria-label={levelThreeCopy.playersLabel(standing.name)}
                  className="mt-3 flex flex-wrap gap-2"
                >
                  {roster.map((player) => (
                    <li
                      key={player.playerId}
                      className="rounded-lg border px-3 py-2 font-bold"
                    >
                      {player.name}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-sm font-bold">
                  {levelThreeCopy.noAssignedPlayers}
                </p>
              )}
            </li>
          )
        })}
      </ol>
    </section>
  )
}
