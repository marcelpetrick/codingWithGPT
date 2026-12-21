import { ref } from 'vue'

export type ZineToastAction = {
  label: string
  icon?: string
  onClick: () => void | Promise<void>
}

export type ZineToastInput = {
  title: string
  description?: string
  color?: 'error' | 'warning' | 'neutral'
  duration?: number
  actions?: ZineToastAction[]
  onDismiss?: () => void
}

export type ZineToastItem = ZineToastInput & {
  id: number
}

const DEFAULT_DURATION_MS = 5000

const toasts = ref<ZineToastItem[]>([])
const timers = new Map<number, ReturnType<typeof setTimeout>>()
let nextToastId = 0

function remove(id: number | string) {
  const numericId = Number(id)
  const timer = timers.get(numericId)
  if (timer) {
    clearTimeout(timer)
    timers.delete(numericId)
  }

  const dismissed = toasts.value.find((item) => item.id === numericId)
  if (!dismissed) return

  toasts.value = toasts.value.filter((item) => item.id !== numericId)
  dismissed.onDismiss?.()
}

function add(input: ZineToastInput): ZineToastItem {
  const id = ++nextToastId
  const item: ZineToastItem = {
    ...input,
    id,
  }

  toasts.value = [...toasts.value, item]

  const duration = input.duration ?? DEFAULT_DURATION_MS
  if (duration > 0 && typeof window !== 'undefined') {
    const timer = setTimeout(() => remove(id), duration)
    timers.set(id, timer)
  }

  return item
}

export function useZineToast() {
  return {
    toasts,
    add,
    remove,
  }
}
