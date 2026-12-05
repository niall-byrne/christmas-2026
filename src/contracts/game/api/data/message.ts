import { GameEventType } from "@/contracts/game/api/data/gameEvent"

export interface SendGameMessageResponse {
  ok: true
  id: string
  sentAt: string
}

export interface GameMessageSender {
  id: string
  name: string
  teamId: string | null
  teamName: string | null
  teamColor: string | null
}

export interface GameMessageSentData {
  id: string
  gameId: string
  sender: GameMessageSender
  text: string
  sentAt: string
}

export interface GameMessageSentEvent {
  type: GameEventType.MESSAGE_SENT
  data: GameMessageSentData
}
