import { z } from "zod"

export const GameLobbySnapshotSchema = z
  .object({
    readinessByPlayerId: z.record(z.string(), z.boolean()),
  })
  .strict()
