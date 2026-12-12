export function LobbyMutationError({ message }: { message: string }) {
  return (
    <p role="alert" className="mt-3 font-bold text-red-800 dark:text-red-200">
      {message}
    </p>
  )
}
