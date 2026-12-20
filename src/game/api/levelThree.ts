import type { TeamStanding } from "@/contracts/game/api/data/game"
import type { TeamState } from "@/contracts/game/api/data/team"

export function computeLevelThreeStandings(teams: TeamState[]): {
  teamStandings: TeamStanding[]
  bonusCardWinner: { teamIds: string[] }
} {
  const sorted = [...teams].sort(
    (left, right) =>
      right.score - left.score || left.teamId.localeCompare(right.teamId)
  )
  if (sorted.length === 0) {
    return { teamStandings: [], bonusCardWinner: { teamIds: [] } }
  }

  const topScore = sorted[0].score
  const teamStandings = sorted.map((team, index) => {
    const isWinner = team.score === topScore
    return {
      teamId: team.teamId,
      name: team.name,
      color: team.color,
      score: team.score,
      rank: isWinner ? 1 : index + 1,
      isWinner,
    }
  })

  return {
    teamStandings,
    bonusCardWinner: {
      teamIds: teamStandings
        .filter((standing) => standing.isWinner)
        .map((standing) => standing.teamId)
        .sort((left, right) => left.localeCompare(right)),
    },
  }
}
