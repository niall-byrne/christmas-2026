export function LobbyMutationError({
  message,
  announce = true,
}: {
  message: string
  announce?: boolean
}) {
  return (
    <p
      role={announce ? "alert" : undefined}
      className="mt-3 font-bold text-red-800 dark:text-red-200"
    >
      {message}
    </p>
  )
}
