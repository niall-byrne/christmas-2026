import "server-only"
import type { ApiEndpointInput } from "@/contracts/game/api"
import { ApiEndpointBase } from "@/game/api/endpoints/bases/apiEndpointBase"
import { TeamAssignmentService } from "@/game/api/services/teamAssignment"
import { TeamLeaveService } from "@/game/api/services/teamLeave"
import { TeamParamsSchema } from "@/schemas/game/api/data/team"
import { z } from "zod"

class TeamAssignmentEndpoint extends ApiEndpointBase<typeof TeamParamsSchema> {
  protected override paramsSchema = TeamParamsSchema
  protected override requiresPlayerAuth = true

  protected async execute({
    params,
    logger,
    playerIdentity,
  }: ApiEndpointInput<z.output<typeof TeamParamsSchema>, unknown>) {
    const player = this.requirePlayerIdentity(playerIdentity)
    const data = await new TeamAssignmentService().execute({
      gameId: params.gameId,
      teamId: params.teamId,
      player,
      logger,
    })

    return {
      status: 200,
      data,
    }
  }
}

class TeamLeaveEndpoint extends ApiEndpointBase<typeof TeamParamsSchema> {
  protected override paramsSchema = TeamParamsSchema
  protected override requiresPlayerAuth = true

  protected async execute({
    params,
    logger,
    playerIdentity,
  }: ApiEndpointInput<z.output<typeof TeamParamsSchema>, unknown>) {
    const player = this.requirePlayerIdentity(playerIdentity)
    const data = await new TeamLeaveService().execute({
      gameId: params.gameId,
      teamId: params.teamId,
      player,
      logger,
    })

    return {
      status: 200,
      data,
    }
  }
}

export const POST = new TeamAssignmentEndpoint().handle
export const DELETE = new TeamLeaveEndpoint().handle
