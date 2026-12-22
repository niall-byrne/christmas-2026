"use client"

import { Button } from "@/ui/components/primitives/button"
import { LevelTwoRole } from "@/contracts/game/api/data/levelTwo"
import { gameActionStyles } from "@/game/ui/strings/actionStyles"
import { levelTwoCopy } from "@/game/ui/strings/levelTwo"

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
  const roleLabel =
    role === LevelTwoRole.PLANTER
      ? levelTwoCopy.planterRole
      : levelTwoCopy.decoratorRole

  return (
    <article className="flex h-full flex-col rounded-xl border-2 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-xl font-black">{roleLabel}</h3>
          <p className="mt-1 text-sm font-semibold">
            {role === LevelTwoRole.PLANTER
              ? levelTwoCopy.planterRoleDescription
              : levelTwoCopy.decoratorRoleDescription}
          </p>
        </div>
        <span
          className={`rounded-lg border-2 px-3 py-2 text-sm font-black ${
            isSelectedByCurrent
              ? gameActionStyles.selected
              : isTakenByTeammate
                ? "border-amber-800 bg-amber-100 text-amber-950"
                : "border-blue-800 bg-blue-100 text-blue-950"
          }`}
          aria-label={
            isSelectedByCurrent
              ? levelTwoCopy.selectedByYou
              : isTakenByTeammate
                ? levelTwoCopy.taken
                : levelTwoCopy.available
          }
        >
          {isSelectedByCurrent
            ? levelTwoCopy.selectedByYou
            : isTakenByTeammate
              ? levelTwoCopy.takenBy(
                  teammateName ?? levelTwoCopy.teammateFallback
                )
              : levelTwoCopy.available}
        </span>
      </div>
      {isSelectedByCurrent ? (
        <div className="mt-auto grid gap-3 pt-4 sm:grid-cols-2">
          <Button
            variant="outline"
            className={`min-h-12 w-full ${gameActionStyles.cancel}`}
            disabled={inFlight}
            onClick={onDeselect}
          >
            {levelTwoCopy.deselectRole}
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
              {levelTwoCopy.switchRole}
            </Button>
          )}
        </div>
      ) : (
        <Button
          className="mt-auto min-h-12 w-full"
          disabled={inFlight || isTakenByTeammate}
          onClick={() => onSelect(role)}
        >
          {levelTwoCopy.selectRole}
        </Button>
      )}
    </article>
  )
}
