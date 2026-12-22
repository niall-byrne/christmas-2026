export const lobbyCopy = {
  title: "Lobby",
  unavailable: "This game is unavailable or has expired.",
  loading: "Loading lobby…",
  syncing: "The lobby is out of sync. Try again.",
  retry: "Retry",
  passwordTitle: "Enter the room password",
  passwordLabel: "Room password",
  join: "Enter room",
  incorrectPassword: "The room password is incorrect.",
  claimTitle: "Claim a name",
  claimDescription: "Choose one of the available names for this game.",
  claimAction: "Claim name",
  claimEmpty: "There are no available names left.",
  identityLabel: "Playing as",
  unassignedTitle: "Players without a team",
  unassignedEmpty: "All players are assigned.",
  teamsTitle: "Teams",
  teamCreate: "Create team",
  teamCreateTitle: "Create a team",
  teamNameLabel: "Team name",
  teamColorLabel: "Team color",
  teamCreateAction: "Create team",
  teamCancel: "Cancel",
  teamJoin: "Join team",
  teamOpenSlot: "Open slot",
  teamFull: "Team full",
  teamReady: "Ready",
  teamWaiting: "Not ready",
  unclaimed: "Unclaimed",
  teamBack: "Back to lobby",
  teamLeave: "Leave team",
  teamLeaveConfirmTitle: "Leave this team?",
  teamLeaveConfirmBody:
    "You will become unassigned and your readiness will be cleared.",
  teamLeaveConfirmAction: "Leave team",
  leaveGame: "Leave game",
  leaveGameConfirmTitle: "Leave the game?",
  leaveGameConfirmBody:
    "You will lose your claimed name and can claim a name again later.",
  leaveGameConfirmAction: "Leave game",
  qrCode: "QR Code",
  qrTitle: "Lobby invitation",
  qrDescription:
    "Share this QR code or link to invite others. It includes the lobby password.",
  qrInvitationLabel: "Invitation link",
  qrCopy: "Copy link",
  qrCopied: "Invitation link copied.",
  qrCopyError: "Could not copy the link. Select and copy it manually.",
  qrLoadError: "Could not generate the QR code. Use the invitation link below.",
  qrGenerating: "Generating QR code…",
  ready: "READY!",
  waiting: "WAITING…",
  waitingTitle: "Waiting for other players...",
  waitingAction: "I'm not ready!",
  close: "Close",
  countdownPrefix: "Game starts in",
  countdownSeconds: (seconds: number) => `${seconds} seconds`,
  countdownConsensus: (seconds: number) =>
    `Lobby consensus reached. Game starts in ${seconds} seconds.`,
  countdownAnnouncement: (seconds: number) =>
    `Game starts in ${seconds} seconds.`,
  countdownSecondsLabel: "seconds",
  consensusBreak: "Countdown cancelled because lobby readiness changed.",
  gameStarted: "Game already started",
  gameStartedDescription:
    "New players can no longer join. Gameplay is not available in this lobby view.",
  playerDetails: "Player details",
  playerDetailsAction: "View details",
  playerTeam: (teamName: string) => `Team: ${teamName}`,
  playerUnassigned: "Team: Unassigned",
  playerReady: "Readiness: Ready",
  playerWaiting: "Readiness: Not ready",
  removalVote: "Vote to remove",
  removalApproved: "You approved this removal vote",
  removalRetract: "Retract my approval",
  removalStartConfirmTitle: "Vote to remove this player?",
  removalStartConfirmBody:
    "This is an approval vote. One approval does not immediately remove the player; every eligible player must approve.",
  removalConfirmAction: "Submit vote",
  removalRetractConfirmTitle: "Retract your approval?",
  removalRetractConfirmBody:
    "The pending removal vote will remain until it is cancelled or the target is removed.",
  removalRetractAction: "Retract approval",
  removalRemoved: "This player has been removed.",
  removalUnavailable: "A removal vote cannot proceed right now.",
  removalStatusUnavailable:
    "Could not load your removal-vote status. Try again.",
  noTarget: "Player not found.",
  localIdentity: "You",
  inFlight: "Working…",
  unexpectedError: "Something went wrong. Please try again.",
} as const

export const lobbyTeamColors = [
  { name: "Red", value: "#991b1b" },
  { name: "Blue", value: "#1e40af" },
  { name: "Green", value: "#166534" },
  { name: "Purple", value: "#6b21a8" },
  { name: "Amber", value: "#92400e" },
  { name: "Teal", value: "#115e59" },
] as const

export function lobbyTeamColorName(color: string): string {
  return (
    lobbyTeamColors.find((preset) => preset.value === color.toLowerCase())
      ?.name ?? "Custom"
  )
}
