export async function sendGameMessage(
  gameId: string,
  text: string
): Promise<void> {
  let response: Response
  try {
    response = await fetch(
      `/api/v1/games/${encodeURIComponent(gameId)}/messages`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      }
    )
  } catch {
    throw new Error("The message could not be sent. Check your connection.")
  }

  if (response.ok) return

  const message = await readErrorMessage(response)
  const retryAfter = response.headers.get("Retry-After")
  const retryMessage =
    response.status === 429 && retryAfter
      ? ` Try again in ${retryAfter} second${retryAfter === "1" ? "" : "s"}.`
      : ""
  throw new Error(`${message}${retryMessage}`)
}

async function readErrorMessage(response: Response): Promise<string> {
  try {
    const result: unknown = await response.json()
    if (
      typeof result === "object" &&
      result !== null &&
      "message" in result &&
      typeof result.message === "string"
    ) {
      return result.message
    }
  } catch {
    // Fall through to the user-facing default.
  }
  return "The message could not be sent."
}
