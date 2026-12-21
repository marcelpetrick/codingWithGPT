// Stop waiting even for work such as canvas rendering that cannot itself be
// interrupted. Abort any reads still in flight on timeout or cancellation.
export async function withDeadline<T>(
  signal: AbortSignal | undefined,
  milliseconds: number,
  work: (signal: AbortSignal) => Promise<T>
) {
  signal?.throwIfAborted()
  const controller = new AbortController()
  const abort = () => controller.abort(signal?.reason)
  signal?.addEventListener('abort', abort)
  const timer = window.setTimeout(() => controller.abort(), milliseconds)
  const cancelled = new Promise<never>((_, reject) => {
    controller.signal.onabort = () => reject(controller.signal.reason)
  })
  try {
    return await Promise.race([work(controller.signal), cancelled])
  } finally {
    window.clearTimeout(timer)
    controller.signal.onabort = null
    signal?.removeEventListener('abort', abort)
    // Promise.all can reject while a sibling request is still in flight.
    controller.abort()
  }
}
