import "server-only"
import { gameCreateScript } from "@/game/api/redis/scripts/gameCreate"
import { gameReadSnapshotScript } from "@/game/api/redis/scripts/gameReadSnapshot"
import { gameUpdateScript } from "@/game/api/redis/scripts/gameUpdate"
import { playerClaimScript } from "@/game/api/redis/scripts/playerClaim"
import { playerReadySetScript } from "@/game/api/redis/scripts/playerReadySet"
import { teamCreateScript } from "@/game/api/redis/scripts/teamCreate"
import { teamScoreUpdateScript } from "@/game/api/redis/scripts/teamScoreUpdate"

export class GameScripts {
  static readonly gameCreate = gameCreateScript
  static readonly gameUpdate = gameUpdateScript
  static readonly gameReadSnapshot = gameReadSnapshotScript
  static readonly playerClaim = playerClaimScript
  static readonly playerReadySet = playerReadySetScript
  static readonly teamCreate = teamCreateScript
  static readonly teamScoreUpdate = teamScoreUpdateScript
}
