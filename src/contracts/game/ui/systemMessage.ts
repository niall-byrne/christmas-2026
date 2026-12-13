export type GameSystemMessage = {
  kind: "system"
  id: string
  gameId: string
  text: string
}
