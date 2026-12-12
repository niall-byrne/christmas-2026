"use client"

import type { TeamState } from "@/contracts/game/api/data/team"
import { lobbyTeamColorName } from "@/game/ui/strings/lobby"

export function LobbyTeamHeading({
  team,
  onOpen,
}: {
  team: Pick<TeamState, "name" | "color">
  onOpen?: () => void
}) {
  const content = (
    <>
      <h3 className="text-lg font-bold">{team.name}</h3>
      <p className="mt-1 flex items-center gap-2 text-sm font-semibold">
        <span
          aria-hidden="true"
          className="size-4 rounded-full border-2 border-zinc-950"
          style={{ backgroundColor: team.color }}
        />
        Team color: {lobbyTeamColorName(team.color)}
      </p>
    </>
  )

  return onOpen ? (
    <button
      type="button"
      onClick={onOpen}
      className="min-h-12 w-full text-left"
    >
      {content}
    </button>
  ) : (
    <div>{content}</div>
  )
}
