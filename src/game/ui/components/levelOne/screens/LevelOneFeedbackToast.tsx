export function LevelOneFeedbackToast({ message }: { message: string | null }) {
  if (!message) return null

  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className="pointer-events-none fixed inset-x-3 top-[max(5.5rem,calc(env(safe-area-inset-top)+4.5rem))] z-[80] mx-auto max-w-md rounded-xl border-2 border-emerald-950 bg-emerald-100 px-5 py-4 text-center text-lg leading-snug font-black text-emerald-950 shadow-2xl sm:top-24"
    >
      {message}
    </div>
  )
}
