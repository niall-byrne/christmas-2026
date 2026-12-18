import type { ApiEndpointInput } from "@/contracts/game/api"
import { ApiEndpointBase } from "@/game/api/endpoints/bases/apiEndpointBase"
import { LevelTwoRoleService } from "@/game/api/services/levelTwoRole"
import { GameParamsSchema } from "@/schemas/game/api/data/game"
import { LevelTwoRoleSelectBodySchema } from "@/schemas/game/api/data/levelTwo"
import { z } from "zod"

class LevelTwoRoleSetEndpoint extends ApiEndpointBase<
  typeof GameParamsSchema,
  typeof LevelTwoRoleSelectBodySchema
> {
  protected override paramsSchema = GameParamsSchema
  protected override bodySchema = LevelTwoRoleSelectBodySchema
  protected override requireRequestBody = true
  protected override requiresPlayerAuth = true

  protected override async execute({
    params,
    body,
    logger,
    playerIdentity,
  }: ApiEndpointInput<
    z.output<typeof GameParamsSchema>,
    z.output<typeof LevelTwoRoleSelectBodySchema>
  >) {
    const player = this.requirePlayerIdentity(playerIdentity)
    const data = await new LevelTwoRoleService().execute({
      gameId: params.gameId,
      player,
      role: body.role,
      selected: true,
      logger,
    })
    return { status: 200, data }
  }
}

class LevelTwoRoleUnsetEndpoint extends ApiEndpointBase<
  typeof GameParamsSchema,
  z.ZodType
> {
  protected override paramsSchema = GameParamsSchema
  protected override requiresPlayerAuth = true

  protected override async execute({
    params,
    logger,
    playerIdentity,
  }: ApiEndpointInput<z.output<typeof GameParamsSchema>, unknown>) {
    const player = this.requirePlayerIdentity(playerIdentity)
    const data = await new LevelTwoRoleService().execute({
      gameId: params.gameId,
      player,
      selected: false,
      logger,
    })
    return { status: 200, data }
  }
}

export const LevelTwoRoleSet = new LevelTwoRoleSetEndpoint().handle
export const LevelTwoRoleUnset = new LevelTwoRoleUnsetEndpoint().handle
