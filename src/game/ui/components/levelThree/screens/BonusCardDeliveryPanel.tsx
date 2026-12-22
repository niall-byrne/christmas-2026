import Image from "next/image"
import type { GameReadResponse } from "@/contracts/game/api/data/game"
import { Button } from "@/ui/components/primitives/button"
import { levelThreeCopy } from "@/game/ui/strings/levelThree"

export function BonusCardDeliveryPanel({
  snapshot,
  bonusCard,
  revealed,
  onReveal,
}: {
  snapshot: GameReadResponse
  bonusCard: string
  revealed: boolean
  onReveal: () => void
}) {
  if (snapshot.game.currentLevel !== 3) return null
  const winnerIds = snapshot.game.completion.bonusCardWinner.teamIds
  const winningTeams = snapshot.game.completion.teamStandings.filter((team) =>
    winnerIds.includes(team.teamId)
  )

  return (
    <section aria-labelledby="bonus-card-heading">
      <h2 id="bonus-card-heading" className="text-2xl font-black">
        {levelThreeCopy.bonusCardTitle}
      </h2>
      <div className="mt-4 rounded-lg border-2 p-5">
        <p className="text-sm font-black uppercase">
          {levelThreeCopy.bonusCardLabel}
        </p>
        <p className="mt-2 text-2xl font-black">{bonusCard}</p>
        {!revealed ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-3 min-h-9 border-2 border-foreground bg-foreground px-3 font-black text-background hover:bg-foreground/90 hover:text-background"
            onClick={onReveal}
          >
            {levelThreeCopy.revealWinningTeam(winnerIds.length)}
          </Button>
        ) : (
          <div className="mt-5" aria-live="polite">
            <p className="font-black">
              {winnerIds.length > 1
                ? levelThreeCopy.tiedWinningTeams
                : levelThreeCopy.winningTeam}
            </p>
            <div className="mt-3 space-y-4">
              {winningTeams.map((team) => {
                const roster = snapshot.players.filter(
                  (player) => player.teamId === team.teamId
                )
                return (
                  <article
                    key={team.teamId}
                    className="rounded-lg border-2 p-4"
                  >
                    <div className="flex items-center gap-3">
                      <Image
                        src="/images/Asset-Level3-Trophy-Scaled.png"
                        width={48}
                        height={64}
                        unoptimized
                        alt=""
                        aria-hidden="true"
                        className="h-16 w-12 object-contain"
                      />
                      <h3 className="text-xl font-black">{team.name}</h3>
                    </div>
                    {roster.length > 0 ? (
                      <ul
                        aria-label={levelThreeCopy.bonusPlayersLabel(team.name)}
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
                        {levelThreeCopy.noEligiblePlayers}
                      </p>
                    )}
                  </article>
                )
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
