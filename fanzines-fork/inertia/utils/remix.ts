import { toRaw } from 'vue'
import type { Data } from '@generated/data'

export type Remix = {
  bytes: Uint8Array<ArrayBuffer>
  intent: 'remix' | 'owner_remix'
}

// Only the editor mounted by this visit can take the archive. Keep the bytes
// outside Inertia props so history, reloads and other visits cannot replay it.
const transfers = new WeakMap<Data.SharedProps, Remix>()

export function transferRemix(destination: Data.SharedProps, remix: Remix) {
  transfers.set(destination, remix)
  return () => transfers.delete(destination)
}

export function takeRemix(destination: Data.SharedProps) {
  const key = toRaw(destination)
  const remix = transfers.get(key)
  transfers.delete(key)
  return remix
}
