"use client"

import {
  useEffect,
  useRef,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react"
import type {
  PlayerState,
  PlayerUnassignedState,
} from "@/contracts/game/api/data/player"
import type { TeamState } from "@/contracts/game/api/data/team"
import { AccessibilityToggle } from "@/ui/components/primitives/accessibility"
import { Button } from "@/ui/components/primitives/button"
import { Input } from "@/ui/components/primitives/input"
import { GameMessageComposer } from "@/game/ui/components/messages/GameMessageComposer"
import { GameMessageToastStack } from "@/game/ui/components/messages/GameMessageToastStack"
import {
  lobbyCopy,
  lobbyTeamColorName,
  lobbyTeamColors,
} from "@/game/ui/strings/lobby"
import { useLobbyController } from "@/game/ui/state/hooks/lobby/useLobbyController"
import { useLobbyStateAction } from "@/game/ui/state/hooks/lobby/useLobbyStateAction"
import { useLobbyStateGame } from "@/game/ui/state/hooks/lobby/useLobbyStateGame"
import { useLobbyStatePlayer } from "@/game/ui/state/hooks/lobby/useLobbyStatePlayer"
import { useLobbyStateRemovalVote } from "@/game/ui/state/hooks/lobby/useLobbyStateRemovalVote"
import { useLobbyStateTeam } from "@/game/ui/state/hooks/lobby/useLobbyStateTeam"

function Modal({
  title,
  children,
  onClose,
}: {
  title: string
  children: ReactNode
  onClose?: () => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const previousFocus = useRef<HTMLElement | null>(null)

  useEffect(() => {
    previousFocus.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null
    const first = ref.current?.querySelector<HTMLElement>(
      "button:not([disabled]), input:not([disabled]):not([type='hidden']), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex='-1'])"
    )
    ;(first ?? ref.current)?.focus()

    return () => {
      if (previousFocus.current?.isConnected) previousFocus.current.focus()
    }
  }, [])

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      event.preventDefault()
      onClose?.()
      return
    }
    if (event.key !== "Tab") return

    const dialog = ref.current
    if (!dialog) return
    const focusable = Array.from(
      dialog.querySelectorAll<HTMLElement>(
        "button:not([disabled]), input:not([disabled]):not([type='hidden']), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex='-1'])"
      )
    ).filter((element) => element.getClientRects().length > 0)
    const first = focusable[0]
    const last = focusable[focusable.length - 1]

    if (!first || !last) {
      event.preventDefault()
      dialog.focus()
    } else if (
      event.shiftKey &&
      (document.activeElement === first ||
        !dialog.contains(document.activeElement))
    ) {
      event.preventDefault()
      last.focus()
    } else if (
      !event.shiftKey &&
      (document.activeElement === last ||
        !dialog.contains(document.activeElement))
    ) {
      event.preventDefault()
      first.focus()
    }
  }

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end bg-black/65 p-0 sm:items-center sm:justify-center sm:p-6"
      role="presentation"
      onKeyDown={handleKeyDown}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose?.()
      }}
    >
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby="lobby-modal-title"
        tabIndex={-1}
        className="max-h-[85dvh] w-full overflow-y-auto rounded-t-2xl border-2 border-zinc-950 bg-white p-4 text-zinc-950 shadow-2xl sm:max-w-lg sm:rounded-2xl dark:border-white dark:bg-zinc-950 dark:text-white"
      >
        <h2 id="lobby-modal-title" className="text-xl font-bold">
          {title}
        </h2>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  )
}

function ReadyBadge({ ready }: { ready: boolean }) {
  return (
    <span
      className={`inline-flex min-h-11 items-center rounded-md border px-3 py-2 text-sm font-bold ${ready ? "border-green-800 bg-green-100 text-green-950" : "border-zinc-800 bg-zinc-100 text-zinc-950"}`}
    >
      {ready ? lobbyCopy.teamReady : lobbyCopy.teamWaiting}
    </span>
  )
}

export function LobbyExperience({
  gameId,
  initialPassword,
}: {
  gameId: string
  initialPassword: string | null
}) {
  const controller = useLobbyController(gameId, initialPassword)
  const gameState = useLobbyStateGame(initialPassword)
  const teamState = useLobbyStateTeam(controller.snapshot)
  const playerState = useLobbyStatePlayer(controller.snapshot)
  const action = useLobbyStateAction()
  const inFlight = action.inFlight
  const lobbyIdentity = controller.identity
  const lobbySnapshot = controller.snapshot
  const removalVote = useLobbyStateRemovalVote({
    targetPlayerId: playerState.selectedPlayerId,
    callerPlayerId: lobbyIdentity?.playerId ?? null,
    fetchStatus: controller.getVoteStatus,
    revision: lobbySnapshot?.revision ?? null,
  })
  const voteStatus = removalVote.status

  async function approveSelectedRemoval(playerId: string) {
    await action.run(async () => {
      const result = await controller.approveRemoval(playerId)
      if (result === null) return
      playerState.setConfirmRemoval(false)
      await removalVote.refresh()
    })
  }

  async function retractSelectedRemoval(playerId: string) {
    await action.run(async () => {
      const result = await controller.retractRemoval(playerId)
      if (result === null) return
      playerState.setConfirmRetract(false)
      await removalVote.refresh()
    })
  }

  function submitPassword(event: FormEvent) {
    event.preventDefault()
    void action.run(() => controller.joinRoom(gameState.password))
  }

  function handleReadiness() {
    if (localPlayer?.ready) {
      gameState.setWaitingOpen(true)
    } else {
      void action.run(async () => {
        const result = await controller.setReady(true)
        if (result !== null) gameState.setWaitingOpen(true)
      })
    }
  }

  function submitCreateTeam(event: FormEvent) {
    event.preventDefault()
    void action.run(async () => {
      const result = await controller.createTeam(
        teamState.teamName.trim(),
        teamState.teamColor
      )
      if (result === null) return
      teamState.setCreateOpen(false)
      teamState.resetTeamForm()
    })
  }

  const snapshot = controller.snapshot

  if (controller.view === "loading") {
    return (
      <LobbyShell title={lobbyCopy.title}>
        <p role="status" className="rounded-lg border p-4 font-semibold">
          {lobbyCopy.loading}
        </p>
      </LobbyShell>
    )
  }

  if (controller.view === "unavailable") {
    return (
      <LobbyShell title={lobbyCopy.title}>
        <section className="rounded-xl border-2 p-5">
          <p className="font-bold">{lobbyCopy.unavailable}</p>
          <Button
            className="mt-4 min-h-12"
            onClick={() => void controller.retry()}
          >
            {lobbyCopy.retry}
          </Button>
        </section>
      </LobbyShell>
    )
  }

  if (controller.view === "password") {
    return (
      <LobbyShell title={lobbyCopy.title}>
        <section className="mx-auto max-w-md rounded-xl border-2 p-5">
          <h2 className="text-xl font-bold">{lobbyCopy.passwordTitle}</h2>
          <form className="mt-4 space-y-4" onSubmit={submitPassword}>
            <label
              className="block font-bold"
              htmlFor="room-gameState.password"
            >
              {lobbyCopy.passwordLabel}
            </label>
            <Input
              id="room-gameState.password"
              type="password"
              value={gameState.password}
              onChange={(event) => gameState.setPassword(event.target.value)}
              required
              disabled={inFlight}
            />
            <Button
              type="submit"
              className="min-h-12 w-full"
              disabled={inFlight || !gameState.password.trim()}
            >
              {inFlight ? lobbyCopy.inFlight : lobbyCopy.join}
            </Button>
            {controller.passwordError && (
              <p
                role="alert"
                className="font-bold text-red-800 dark:text-red-200"
              >
                {controller.passwordError}
              </p>
            )}
          </form>
        </section>
      </LobbyShell>
    )
  }

  if (!snapshot) {
    return (
      <LobbyShell title={lobbyCopy.title}>
        <section className="rounded-xl border-2 p-5">
          <p role="alert" className="font-bold">
            {lobbyCopy.syncing}
          </p>
          <Button
            className="mt-4 min-h-12"
            disabled={inFlight}
            onClick={() => void action.run(controller.retry)}
          >
            {inFlight ? lobbyCopy.inFlight : lobbyCopy.retry}
          </Button>
        </section>
      </LobbyShell>
    )
  }

  if (snapshot.level !== 0) {
    return (
      <LobbyShell title={lobbyCopy.title}>
        <section className="rounded-xl border-2 p-6 text-center">
          <h2 className="text-2xl font-bold">{lobbyCopy.gameStarted}</h2>
          <p className="mt-3">{lobbyCopy.gameStartedDescription}</p>
        </section>
      </LobbyShell>
    )
  }

  if (controller.view === "sync-error") {
    return (
      <LobbyShell title={lobbyCopy.title}>
        <section className="rounded-xl border-2 p-5">
          <p role="alert" className="font-bold">
            {lobbyCopy.syncing}
          </p>
          <Button
            className="mt-4 min-h-12"
            disabled={inFlight}
            onClick={() => void action.run(controller.retry)}
          >
            {inFlight ? lobbyCopy.inFlight : lobbyCopy.retry}
          </Button>
        </section>
      </LobbyShell>
    )
  }

  if (controller.view === "claim") {
    return (
      <LobbyShell title={lobbyCopy.title}>
        <ClaimView
          names={controller.availableNames}
          onClaim={(name) =>
            action.run(async () => {
              await controller.claimName(name)
            })
          }
          error={controller.mutationError}
          inFlight={inFlight}
        />
      </LobbyShell>
    )
  }

  const identity = controller.identity
  const localTeam = identity
    ? snapshot.teams.find((team) =>
        team.players.some((player) => player.playerId === identity.playerId)
      )
    : null
  const localPlayer =
    localTeam?.players.find(
      (player) => player.playerId === identity?.playerId
    ) ??
    snapshot.unassignedPlayers.find(
      (player) => player.playerId === identity?.playerId
    )

  if (teamState.selectedTeamId) {
    const team = snapshot.teams.find(
      (item) => item.teamId === teamState.selectedTeamId
    )
    if (team) {
      return (
        <LobbyShell title={team.name}>
          <TeamDrillDown
            team={team}
            identity={identity}
            onBack={() => teamState.setSelectedTeamId(null)}
            onPlayer={(playerId) => playerState.setSelectedPlayerId(playerId)}
            onLeave={() => teamState.setConfirmLeaveTeam(true)}
          />
          {teamState.confirmLeaveTeam && (
            <Modal
              title={lobbyCopy.teamLeaveConfirmTitle}
              onClose={() => teamState.setConfirmLeaveTeam(false)}
            >
              <p>{lobbyCopy.teamLeaveConfirmBody}</p>
              <div className="mt-5 flex gap-3">
                <Button
                  variant="destructive"
                  className="min-h-12 flex-1"
                  disabled={inFlight}
                  onClick={() =>
                    void action.run(async () => {
                      const result = await controller.leaveTeam(team.teamId)
                      if (result === null) return
                      teamState.setConfirmLeaveTeam(false)
                      teamState.setSelectedTeamId(null)
                    })
                  }
                >
                  {inFlight
                    ? lobbyCopy.inFlight
                    : lobbyCopy.teamLeaveConfirmAction}
                </Button>
                <Button
                  variant="outline"
                  className="min-h-12"
                  onClick={() => teamState.setConfirmLeaveTeam(false)}
                >
                  {lobbyCopy.teamCancel}
                </Button>
              </div>
              {controller.mutationError && (
                <p
                  role="alert"
                  className="mt-3 font-bold text-red-800 dark:text-red-200"
                >
                  {controller.mutationError}
                </p>
              )}
            </Modal>
          )}
        </LobbyShell>
      )
    }
  }

  if (playerState.selectedPlayerId) {
    const player = [
      ...snapshot.teams.flatMap((team) =>
        team.players.map((player) => ({ player, team }))
      ),
      ...snapshot.unassignedPlayers.map((player) => ({ player, team: null })),
    ].find((entry) => entry.player.playerId === playerState.selectedPlayerId)
    if (player) {
      const isLocal = player.player.playerId === identity?.playerId
      return (
        <LobbyShell title={lobbyCopy.playerDetails}>
          <section className="rounded-xl border-2 p-5">
            <Button
              variant="outline"
              className="mb-4 min-h-12"
              onClick={() => playerState.setSelectedPlayerId(null)}
            >
              ← {lobbyCopy.teamBack}
            </Button>
            <h2 className="text-2xl font-bold">
              {player.player.name}
              {isLocal ? ` (${lobbyCopy.localIdentity})` : ""}
            </h2>
            <p className="mt-3 font-semibold">
              {player.team
                ? lobbyCopy.playerTeam(player.team.name)
                : lobbyCopy.playerUnassigned}
            </p>
            <p className="mt-2 font-semibold">
              {player.player.ready
                ? lobbyCopy.playerReady
                : lobbyCopy.playerWaiting}
            </p>
            {!isLocal && (
              <div className="mt-5">
                {removalVote.loading ||
                (!voteStatus && !removalVote.statusError) ? (
                  <p role="status" className="font-semibold">
                    {lobbyCopy.loading}
                  </p>
                ) : removalVote.statusError ? (
                  <div>
                    <p
                      role="alert"
                      className="font-bold text-red-800 dark:text-red-200"
                    >
                      {removalVote.statusError}
                    </p>
                    <Button
                      variant="outline"
                      className="mt-3 min-h-12 w-full"
                      onClick={() => void removalVote.refresh()}
                    >
                      {lobbyCopy.retry}
                    </Button>
                  </div>
                ) : voteStatus?.approved ? (
                  <Button
                    variant="outline"
                    className="min-h-12 w-full"
                    disabled={inFlight}
                    onClick={() => playerState.setConfirmRetract(true)}
                  >
                    {lobbyCopy.removalRetract}
                  </Button>
                ) : (
                  <Button
                    variant="destructive"
                    className="min-h-12 w-full"
                    disabled={inFlight}
                    onClick={() => playerState.setConfirmRemoval(true)}
                  >
                    {lobbyCopy.removalVote}
                  </Button>
                )}
              </div>
            )}
          </section>
          {playerState.confirmRemoval && (
            <Modal
              title={lobbyCopy.removalStartConfirmTitle}
              onClose={() => playerState.setConfirmRemoval(false)}
            >
              <p>{lobbyCopy.removalStartConfirmBody}</p>
              <div className="mt-5 flex gap-3">
                <Button
                  variant="destructive"
                  className="min-h-12 flex-1"
                  disabled={inFlight}
                  onClick={() =>
                    void approveSelectedRemoval(player.player.playerId)
                  }
                >
                  {inFlight
                    ? lobbyCopy.inFlight
                    : lobbyCopy.removalConfirmAction}
                </Button>
                <Button
                  variant="outline"
                  className="min-h-12"
                  onClick={() => playerState.setConfirmRemoval(false)}
                >
                  {lobbyCopy.teamCancel}
                </Button>
              </div>
              {controller.mutationError && (
                <p
                  role="alert"
                  className="mt-3 font-bold text-red-800 dark:text-red-200"
                >
                  {controller.mutationError}
                </p>
              )}
            </Modal>
          )}
          {playerState.confirmRetract && (
            <Modal
              title={lobbyCopy.removalRetractConfirmTitle}
              onClose={() => playerState.setConfirmRetract(false)}
            >
              <p>{lobbyCopy.removalRetractConfirmBody}</p>
              <div className="mt-5 flex gap-3">
                <Button
                  className="min-h-12 flex-1"
                  disabled={inFlight}
                  onClick={() =>
                    void retractSelectedRemoval(player.player.playerId)
                  }
                >
                  {inFlight
                    ? lobbyCopy.inFlight
                    : lobbyCopy.removalRetractAction}
                </Button>
                <Button
                  variant="outline"
                  className="min-h-12"
                  onClick={() => playerState.setConfirmRetract(false)}
                >
                  {lobbyCopy.teamCancel}
                </Button>
              </div>
              {controller.mutationError && (
                <p
                  role="alert"
                  className="mt-3 font-bold text-red-800 dark:text-red-200"
                >
                  {controller.mutationError}
                </p>
              )}
            </Modal>
          )}
        </LobbyShell>
      )
    }
  }

  return (
    <LobbyShell
      title={lobbyCopy.title}
      readiness={
        identity
          ? localTeam
            ? localPlayer?.ready
              ? "waiting"
              : "ready"
            : null
          : null
      }
      onReadiness={handleReadiness}
      readinessDisabled={inFlight}
    >
      {controller.mutationError &&
        !teamState.createOpen &&
        !gameState.waitingOpen &&
        !gameState.confirmLeaveGame && (
          <p
            role="alert"
            className="mb-4 font-bold text-red-800 dark:text-red-200"
          >
            {controller.mutationError}
          </p>
        )}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div>
          <section aria-labelledby="teams-heading">
            <div className="flex items-center justify-between gap-3">
              <h2 id="teams-heading" className="text-xl font-bold">
                {lobbyCopy.teamsTitle}
              </h2>
              {snapshot.teams.length < 6 && (
                <Button
                  className="min-h-12"
                  onClick={() => teamState.setCreateOpen(true)}
                >
                  + {lobbyCopy.teamCreate}
                </Button>
              )}
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {snapshot.teams.map((team) => (
                <TeamCard
                  key={team.teamId}
                  team={team}
                  localPlayerId={identity?.playerId}
                  joinDisabled={inFlight}
                  onOpen={() => teamState.setSelectedTeamId(team.teamId)}
                  onPlayer={(playerId) =>
                    playerState.setSelectedPlayerId(playerId)
                  }
                  onJoin={() =>
                    void action.run(() => controller.joinTeam(team.teamId))
                  }
                />
              ))}
            </div>
          </section>
          <section className="mt-6" aria-labelledby="unassigned-heading">
            <h2 id="unassigned-heading" className="text-xl font-bold">
              {lobbyCopy.unassignedTitle}
            </h2>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {snapshot.unassignedPlayers.length === 0 ? (
                <p className="text-sm font-semibold">
                  {lobbyCopy.unassignedEmpty}
                </p>
              ) : (
                snapshot.unassignedPlayers.map((player) => (
                  <PlayerButton
                    key={player.playerId}
                    player={player}
                    isLocal={player.playerId === identity?.playerId}
                    onOpen={() =>
                      playerState.setSelectedPlayerId(player.playerId)
                    }
                  />
                ))
              )}
            </div>
          </section>
        </div>
        <aside className="rounded-xl border-2 p-4">
          {identity ? (
            <>
              <p className="text-sm font-semibold">{lobbyCopy.identityLabel}</p>
              <button
                className="mt-1 min-h-12 w-full rounded-lg border px-3 text-left text-lg font-bold"
                onClick={() =>
                  playerState.setSelectedPlayerId(identity.playerId)
                }
              >
                {identity.name}{" "}
                <span className="block text-sm">
                  ({lobbyCopy.localIdentity})
                </span>
              </button>
              <Button
                variant="outline"
                className="mt-3 min-h-12 w-full"
                onClick={() => gameState.setConfirmLeaveGame(true)}
              >
                {lobbyCopy.leaveGame}
              </Button>
            </>
          ) : null}
          {controller.availableNames.length > 0 &&
            controller.view === "ready" &&
            !identity && (
              <ClaimView
                names={controller.availableNames}
                onClaim={(name) =>
                  action.run(async () => {
                    await controller.claimName(name)
                  })
                }
                error={controller.mutationError}
                inFlight={inFlight}
              />
            )}
        </aside>
      </div>
      {controller.countdown !== null && controller.countdown > 0 && (
        <div className="fixed inset-x-4 top-20 z-[60] mx-auto max-w-lg rounded-2xl border-4 border-amber-950 bg-amber-100 p-5 text-center text-amber-950 shadow-2xl sm:top-24 sm:p-7">
          <p className="text-xl font-black sm:text-2xl">
            {lobbyCopy.countdownPrefix}
          </p>
          <p
            className="mt-1 text-5xl font-black tabular-nums sm:text-6xl"
            aria-hidden="true"
          >
            {controller.countdown}
          </p>
          <p className="text-lg font-bold">{lobbyCopy.countdownSecondsLabel}</p>
          <p className="sr-only" role="status" aria-live="polite">
            {controller.countdownAnnouncement}
          </p>
        </div>
      )}
      {identity && (
        <section className="mt-6">
          <GameMessageComposer gameId={gameId} hasPlayerIdentity />
          <GameMessageToastStack gameId={gameId} />
        </section>
      )}
      {gameState.waitingOpen && identity && (
        <Modal
          title={lobbyCopy.waitingTitle}
          onClose={() => gameState.setWaitingOpen(false)}
        >
          <Button
            variant="outline"
            className="min-h-12 w-full"
            disabled={inFlight}
            onClick={() =>
              void action.run(async () => {
                const result = await controller.setReady(false)
                if (result === null) return
                gameState.setWaitingOpen(false)
              })
            }
          >
            {lobbyCopy.waitingAction}
          </Button>
          {controller.mutationError && (
            <p
              role="alert"
              className="mt-3 font-bold text-red-800 dark:text-red-200"
            >
              {controller.mutationError}
            </p>
          )}
        </Modal>
      )}
      {teamState.createOpen && (
        <Modal
          title={lobbyCopy.teamCreateTitle}
          onClose={() => teamState.setCreateOpen(false)}
        >
          <form onSubmit={submitCreateTeam} className="space-y-4">
            <div>
              <label className="block font-bold" htmlFor="team-name">
                {lobbyCopy.teamNameLabel}
              </label>
              <Input
                id="team-name"
                value={teamState.teamName}
                onChange={(event) => teamState.setTeamName(event.target.value)}
                maxLength={80}
                required
                disabled={inFlight}
              />
            </div>
            <fieldset>
              <legend className="font-bold">{lobbyCopy.teamColorLabel}</legend>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {lobbyTeamColors.map((color) => (
                  <label
                    key={color.value}
                    className="flex min-h-12 items-center gap-2 rounded-lg border p-2"
                  >
                    <input
                      type="radio"
                      name="team-color"
                      value={color.value}
                      checked={teamState.teamColor === color.value}
                      onChange={() => teamState.setTeamColor(color.value)}
                    />
                    <span
                      className="size-5 rounded-full border-2 border-zinc-950"
                      style={{ background: color.value }}
                    />
                    <span>{color.name}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="flex gap-3">
              <Button
                type="submit"
                className="min-h-12 flex-1"
                disabled={inFlight || !teamState.teamName.trim()}
              >
                {inFlight ? lobbyCopy.inFlight : lobbyCopy.teamCreateAction}
              </Button>
              <Button
                type="button"
                variant="outline"
                className="min-h-12"
                onClick={() => teamState.setCreateOpen(false)}
              >
                {lobbyCopy.teamCancel}
              </Button>
            </div>
            {controller.mutationError && (
              <p
                role="alert"
                className="font-bold text-red-800 dark:text-red-200"
              >
                {controller.mutationError}
              </p>
            )}
          </form>
        </Modal>
      )}
      {gameState.confirmLeaveGame && (
        <Modal
          title={lobbyCopy.leaveGameConfirmTitle}
          onClose={() => gameState.setConfirmLeaveGame(false)}
        >
          <p>{lobbyCopy.leaveGameConfirmBody}</p>
          <div className="mt-5 flex gap-3">
            <Button
              variant="destructive"
              className="min-h-12 flex-1"
              disabled={inFlight}
              onClick={() =>
                void action.run(async () => {
                  const result = await controller.leaveGame()
                  if (result) gameState.setConfirmLeaveGame(false)
                })
              }
            >
              {inFlight ? lobbyCopy.inFlight : lobbyCopy.leaveGameConfirmAction}
            </Button>
            <Button
              variant="outline"
              className="min-h-12"
              onClick={() => gameState.setConfirmLeaveGame(false)}
            >
              {lobbyCopy.teamCancel}
            </Button>
          </div>
          {controller.mutationError && (
            <p
              role="alert"
              className="mt-3 font-bold text-red-800 dark:text-red-200"
            >
              {controller.mutationError}
            </p>
          )}
        </Modal>
      )}
    </LobbyShell>
  )
}

function LobbyShell({
  title,
  readiness,
  onReadiness,
  readinessDisabled,
  children,
}: {
  title: string
  readiness?: "ready" | "waiting" | null
  onReadiness?: () => void
  readinessDisabled?: boolean
  children: ReactNode
}) {
  return (
    <main className="min-h-dvh bg-background text-foreground">
      <header className="sticky top-0 z-40 border-b-2 bg-background/95 px-4 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {readiness && (
              <Button
                className="min-h-12 px-5 text-base font-black"
                onClick={onReadiness}
                disabled={readinessDisabled}
              >
                {readiness === "ready" ? lobbyCopy.ready : lobbyCopy.waiting}
              </Button>
            )}
            <h1 className="text-lg font-bold sm:text-2xl">{title}</h1>
          </div>
          <AccessibilityToggle />
        </div>
      </header>
      <div className="mx-auto max-w-5xl p-4 pb-[max(2rem,env(safe-area-inset-bottom))] sm:p-6">
        {children}
      </div>
    </main>
  )
}

function ClaimView({
  names,
  onClaim,
  error,
  inFlight,
}: {
  names: string[]
  onClaim: (name: string) => void
  error: string | null
  inFlight: boolean
}) {
  return (
    <section className="mx-auto max-w-xl rounded-xl border-2 p-5">
      <h2 className="text-xl font-bold">{lobbyCopy.claimTitle}</h2>
      <p className="mt-2">{lobbyCopy.claimDescription}</p>
      {names.length === 0 ? (
        <p className="mt-4 font-bold">{lobbyCopy.claimEmpty}</p>
      ) : (
        <div className="mt-4 grid gap-2">
          {names.map((name) => (
            <Button
              key={name}
              variant="outline"
              className="min-h-12 justify-start text-left"
              disabled={inFlight}
              onClick={() => onClaim(name)}
            >
              {lobbyCopy.claimAction}: {name}
            </Button>
          ))}
        </div>
      )}
      <div aria-live="polite">
        {error && (
          <p
            role="alert"
            className="mt-3 font-bold text-red-800 dark:text-red-200"
          >
            {error}
          </p>
        )}
      </div>
    </section>
  )
}

function PlayerButton({
  player,
  isLocal,
  onOpen,
}: {
  player: PlayerState | PlayerUnassignedState
  isLocal: boolean
  onOpen: () => void
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="min-h-12 rounded-lg border-2 px-3 py-2 text-left font-bold hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring"
    >
      <span className="flex items-center justify-between gap-3">
        <span>
          {player.name}
          {isLocal && (
            <span className="ml-2 text-sm">({lobbyCopy.localIdentity})</span>
          )}
        </span>
        <span className="shrink-0 text-sm underline">
          {lobbyCopy.playerDetailsAction}
        </span>
      </span>
      <span className="block text-sm">
        {player.ready ? lobbyCopy.teamReady : lobbyCopy.teamWaiting}
      </span>
    </button>
  )
}

function TeamCard({
  team,
  localPlayerId,
  joinDisabled,
  onOpen,
  onPlayer,
  onJoin,
}: {
  team: TeamState
  localPlayerId: string | undefined
  joinDisabled: boolean
  onOpen: () => void
  onPlayer: (playerId: string) => void
  onJoin: () => void
}) {
  const openSlot = team.players.length < 2
  return (
    <article
      className="rounded-xl border-2 bg-card p-4"
      style={{
        borderInlineStartColor: team.color,
        borderInlineStartWidth: "0.5rem",
      }}
    >
      <button
        type="button"
        onClick={onOpen}
        className="min-h-12 w-full text-left"
      >
        <h3 className="text-lg font-bold">{team.name}</h3>
        <p className="mt-1 flex items-center gap-2 text-sm font-semibold">
          <span
            aria-hidden="true"
            className="size-4 rounded-full border-2 border-zinc-950"
            style={{ backgroundColor: team.color }}
          />
          Team color: {lobbyTeamColorName(team.color)}
        </p>
      </button>
      <div className="mt-3 grid gap-2">
        <PlayerSlot
          player={team.players[0]}
          localPlayerId={localPlayerId}
          onOpen={() => {
            const player = team.players[0]
            if (player) onPlayer(player.playerId)
          }}
        />
        <PlayerSlot
          player={team.players[1]}
          localPlayerId={localPlayerId}
          onOpen={() => {
            const player = team.players[1]
            if (player) onPlayer(player.playerId)
          }}
        />
      </div>
      {openSlot && (
        <Button
          className="mt-3 min-h-12 w-full"
          onClick={onJoin}
          disabled={joinDisabled}
        >
          {lobbyCopy.teamJoin}
        </Button>
      )}
    </article>
  )
}

function PlayerSlot({
  player,
  localPlayerId,
  onOpen,
}: {
  player: PlayerState | undefined
  localPlayerId: string | undefined
  onOpen: () => void
}) {
  if (!player)
    return (
      <div className="min-h-12 rounded-lg border border-dashed px-3 py-3 font-bold">
        {lobbyCopy.teamOpenSlot}
      </div>
    )
  return (
    <button
      type="button"
      onClick={onOpen}
      className="min-h-12 rounded-lg border px-3 py-2 text-left hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring"
    >
      <span className="flex items-center justify-between gap-3">
        <span className="font-bold">
          {player.name}
          {player.playerId === localPlayerId
            ? ` (${lobbyCopy.localIdentity})`
            : ""}
        </span>
        <span className="shrink-0 text-sm font-semibold underline">
          {lobbyCopy.playerDetailsAction}
        </span>
      </span>
      <div className="mt-1">
        <ReadyBadge ready={player.ready} />
      </div>
    </button>
  )
}

function TeamDrillDown({
  team,
  identity,
  onBack,
  onPlayer,
  onLeave,
}: {
  team: TeamState
  identity: { playerId: string } | null
  onBack: () => void
  onPlayer: (id: string) => void
  onLeave: () => void
}) {
  const isMember = team.players.some(
    (player) => player.playerId === identity?.playerId
  )
  return (
    <section className="rounded-xl border-2 p-4">
      <div className="flex items-center justify-between gap-3">
        <Button variant="outline" className="min-h-12" onClick={onBack}>
          ← {lobbyCopy.teamBack}
        </Button>
        {isMember && (
          <Button variant="destructive" className="min-h-12" onClick={onLeave}>
            {lobbyCopy.teamLeave}
          </Button>
        )}
      </div>
      <h2 className="mt-5 text-2xl font-bold">{team.name}</h2>
      <p className="mt-1 flex items-center gap-2 font-semibold">
        <span
          aria-hidden="true"
          className="size-4 rounded-full border-2 border-zinc-950"
          style={{ backgroundColor: team.color }}
        />
        Team color: {lobbyTeamColorName(team.color)}
      </p>
      <div className="mt-4 grid gap-3">
        {[0, 1].map((index) => {
          const player = team.players[index]
          return player ? (
            <button
              key={player.playerId}
              type="button"
              onClick={() => onPlayer(player.playerId)}
              className="min-h-12 rounded-lg border-2 px-3 py-3 text-left"
            >
              <span className="font-bold">
                {player.name}
                {player.playerId === identity?.playerId
                  ? ` (${lobbyCopy.localIdentity})`
                  : ""}
              </span>
              <span className="mt-2 block">
                <ReadyBadge ready={player.ready} />
              </span>
              <span className="mt-2 block text-sm font-semibold underline">
                {lobbyCopy.playerDetailsAction}
              </span>
            </button>
          ) : (
            <div
              key={`open-${index}`}
              className="min-h-12 rounded-lg border border-dashed px-3 py-3 font-bold"
            >
              {lobbyCopy.teamOpenSlot}
            </div>
          )
        })}
      </div>
    </section>
  )
}
