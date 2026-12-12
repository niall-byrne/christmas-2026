import { GameEventType } from "@/contracts/game/api/data/gameEvent"

export interface MessageSendRequest {
  text: string
}

export interface MessageSendResponse {
  ok: true
  id: string
  sentAt: string
}

interface GameMessageSender {
  id: string
  name: string
  teamId: string | null
  teamName: string | null
  teamColor: string | null
}

interface GameMessageSentData {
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
