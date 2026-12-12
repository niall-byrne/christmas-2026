import { type APIRequestContext, type APIResponse } from "@playwright/test"

export const E2E_BASE_URL = `http://localhost:${process.env.PLAYWRIGHT_PORT ?? "3000"}`

export interface PlaywrightTestHost {
  request: {
    newContext(options: {
      baseURL: string
      storageState?: Awaited<ReturnType<APIRequestContext["storageState"]>>
    }): Promise<APIRequestContext>
  }
}

export async function createApiContext(
  playwright: PlaywrightTestHost
): Promise<APIRequestContext> {
  return playwright.request.newContext({ baseURL: E2E_BASE_URL })
}

export async function createPlayerApiContext(
  playwright: PlaywrightTestHost,
  session: APIRequestContext
): Promise<APIRequestContext> {
  const storageState = await session.storageState()
  return playwright.request.newContext({
    baseURL: E2E_BASE_URL,
    storageState: {
      ...storageState,
      cookies: storageState.cookies.filter(
        ({ name }) => !name.startsWith("game_player_")
      ),
    },
  })
}

export function requireGameSession(
  context: APIRequestContext | undefined
): APIRequestContext {
  if (!context) {
    throw new Error("Game session was not initialized")
  }
  return context
}

export async function sendRequest(
  context: APIRequestContext,
  path: string,
  method: "get" | "post" | "patch" | "delete",
  data?: unknown
) {
  const options = data === undefined ? undefined : { data }
  switch (method) {
    case "get":
      return context.get(path)
    case "post":
      return context.post(path, options)
    case "patch":
      return context.patch(path, options)
    case "delete":
      return context.delete(path, options)
  }
}

export async function captureResponse(response: APIResponse) {
  return {
    status: response.status(),
    body: await response.json(),
  }
}
