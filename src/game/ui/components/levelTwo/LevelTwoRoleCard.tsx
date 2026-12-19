"use client"

import { Button } from "@/ui/components/primitives/button"
import { LevelTwoRole } from "@/contracts/game/api/data/levelTwo"

export function LevelTwoRoleCard({
  role,
  slotPlayerId,
  currentPlayerId,
  teammateName,
  oppositeSlotPlayerId,
  inFlight,
  onSelect,
  onDeselect,
  onSwitch,
}: {
  role: LevelTwoRole
  slotPlayerId: string | null
  currentPlayerId: string
  teammateName: string | null
  oppositeSlotPlayerId: string | null
  inFlight: boolean
  onSelect: (role: LevelTwoRole) => void
  onDeselect: () => void
  onSwitch: (role: LevelTwoRole) => void
}) {
  const isSelectedByCurrent = slotPlayerId === currentPlayerId
  const isTakenByTeammate = slotPlayerId !== null && !isSelectedByCurrent
  const roleLabel = role === LevelTwoRole.PLANTER ? "Planter" : "Decorator"

  return (
    <article className="rounded-xl border-2 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-xl font-black">{roleLabel}</h3>
          <p className="mt-1 text-sm font-semibold">
            {role === LevelTwoRole.PLANTER
              ? "Move and plant the tree away from the dog."
              : "Drop standard or expensive ornaments onto the planted tree."}
          </p>
        </div>
        <span
          className={`rounded-lg border-2 px-3 py-2 text-sm font-black ${
            isSelectedByCurrent
              ? "border-green-800 bg-green-100 text-green-950 dark:border-green-200 dark:bg-green-950 dark:text-green-100"
              : isTakenByTeammate
                ? "border-amber-800 bg-amber-100 text-amber-950"
                : "border-blue-800 bg-blue-100 text-blue-950"
          }`}
          aria-label={
            isSelectedByCurrent
              ? "Selected by You"
              : isTakenByTeammate
                ? "Taken"
                : "Available"
          }
        >
          {isSelectedByCurrent
            ? "Selected by You"
            : isTakenByTeammate
              ? `Taken — ${teammateName ?? "Teammate"}`
              : "Available"}
        </span>
      </div>
      {isSelectedByCurrent ? (
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Button
            variant="outline"
            className="min-h-12 w-full border-red-800 bg-red-100 text-red-950 dark:border-red-200 dark:bg-red-950 dark:text-red-100"
            disabled={inFlight}
            onClick={onDeselect}
          >
            Deselect Role
          </Button>
          {oppositeSlotPlayerId === null && (
            <Button
              variant="outline"
              className="min-h-12 w-full"
              disabled={inFlight}
              onClick={() =>
                onSwitch(
                  role === LevelTwoRole.PLANTER
                    ? LevelTwoRole.DECORATOR
                    : LevelTwoRole.PLANTER
                )
              }
            >
              Switch Role
            </Button>
          )}
        </div>
      ) : (
        <Button
          className="mt-4 min-h-12 w-full"
          disabled={inFlight || isTakenByTeammate}
          onClick={() => onSelect(role)}
        >
          Select Role
        </Button>
      )}
    </article>
  )
}
