export const levelThreeCopy = {
  title: "Game Over",
  finaleLabel: "Game Over finale",
  tabListLabel: "Game Over sections",
  tabs: {
    teamScores: "Team Scores",
    cardDelivery: "Card Delivery",
    bonusCardDelivery: "Bonus Card Delivery",
  },
  teamScoresTitle: "Final Team Scores",
  winnerRank: (rank: number) => `Winner · Rank ${rank}`,
  rank: (rank: number) => `Rank ${rank}`,
  points: (score: number) => `${score} points`,
  playersLabel: (teamName: string) => `${teamName} players`,
  noAssignedPlayers: "No assigned players",
  cardDeliveryTitle: "Card Delivery",
  revealAll: "Reveal All",
  hideAll: "Hide All",
  hintFace: "Hint",
  recipientFace: "Recipient",
  showHintAction: "Click to show hint",
  revealRecipientAction: "Click to show recipient",
  revealCardLabel: (identifier: string) =>
    `Reveal recipient for hint: ${identifier}`,
  hideCardLabel: (recipient: string) => `Hide recipient for ${recipient}`,
  recipientHiddenAnnouncement: (identifier: string) =>
    `Recipient hidden for hint: ${identifier}`,
  recipientRevealedAnnouncement: (recipient: string) =>
    `Recipient revealed: ${recipient}`,
  allCardsRevealedAnnouncement: (count: number) =>
    `All ${count} cards revealed`,
  allCardsHiddenAnnouncement: "All cards reset to hint face",
  bonusCardTitle: "Bonus Card Delivery",
  bonusCardLabel: "Bonus Card",
  revealWinningTeam: (winnerCount: number) =>
    `Reveal winning team${winnerCount > 1 ? "s" : ""}`,
  tiedWinningTeams: "Tied winning teams",
  winningTeam: "Winning team",
  bonusCardWinnersAnnouncement: "Bonus card winners revealed",
  bonusPlayersLabel: (teamName: string) => `${teamName} bonus card players`,
  noEligiblePlayers: "No eligible assigned players",
} as const
