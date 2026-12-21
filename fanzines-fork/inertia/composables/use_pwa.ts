import { computed, ref } from 'vue'
import { ensureFontStylesheet } from '~/utils/zine_fonts'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

export type SafariInstallTarget = 'ios' | 'macos'

interface LaunchFileHandle {
  kind?: string
  name?: string
  getFile: () => Promise<File>
}

type LaunchQueueWindow = Window & {
  launchQueue?: {
    setConsumer: (
      consumer: (launchParams: { files?: readonly LaunchFileHandle[] }) => void | Promise<void>
    ) => void
  }
}

export type LaunchFileHandler = (file: File) => void | Promise<void>

const installPrompt = ref<BeforeInstallPromptEvent | null>(null)
const isStandalone = ref(false)
const safariInstallTarget = ref<SafariInstallTarget | null>(null)
const isInstallGuideOpen = ref(false)
const isOffline = ref(false)
const hasUpdate = ref(false)
const updateBlocked = ref(false)

let waitingWorker: ServiceWorker | null = null
let initialized = false
let shouldReloadOnControllerChange = false
let pendingLaunchHandle: LaunchFileHandle | null = null
let activeLaunchFileHandler: LaunchFileHandler | null = null

async function deliverLaunchHandle(handle: LaunchFileHandle, handler: LaunchFileHandler) {
  try {
    await handler(await handle.getFile())
  } catch {
    // Ignore unreadable OS launch handles.
  }
}

function initLaunchQueue() {
  const queue = (window as LaunchQueueWindow).launchQueue
  if (!queue || typeof queue.setConsumer !== 'function') return

  queue.setConsumer((launchParams) => {
    const firstHandle = launchParams?.files?.[0]
    if (!firstHandle || typeof firstHandle.getFile !== 'function') return
    if (activeLaunchFileHandler) {
      void deliverLaunchHandle(firstHandle, activeLaunchFileHandler)
      return
    }
    pendingLaunchHandle = firstHandle
  })
}

export function subscribePwaLaunchFiles(handler: LaunchFileHandler): () => void {
  activeLaunchFileHandler = handler
  if (pendingLaunchHandle) {
    const handle = pendingLaunchHandle
    pendingLaunchHandle = null
    void deliverLaunchHandle(handle, handler)
  }
  return () => {
    if (activeLaunchFileHandler === handler) activeLaunchFileHandler = null
  }
}

function detectSafariInstallTarget(): SafariInstallTarget | null {
  const ua = navigator.userAgent || ''
  if (
    !/AppleWebKit/i.test(ua) ||
    /Chrome|Chromium|CriOS|FxiOS|Edg|EdgiOS|OPR|OPiOS|Android|DuckDuckGo/i.test(ua)
  ) {
    return null
  }
  if (
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  ) {
    return 'ios'
  }
  if (!/Macintosh/i.test(ua) || !/Safari\//i.test(ua)) return null
  return Number(ua.match(/Version\/(\d+)/i)?.[1] ?? 0) >= 17 ? 'macos' : null
}

function markUpdateReady(worker: ServiceWorker | null) {
  if (!worker) return
  waitingWorker = worker
  hasUpdate.value = true
  // The old controller may predate offline preparation entirely.
  if (preparation && editorReady.value === undefined) void prepareOfflineEditor()
}

function watchRegistration(registration: ServiceWorkerRegistration) {
  if (registration.waiting && navigator.serviceWorker.controller) {
    markUpdateReady(registration.waiting)
  }
  registration.addEventListener('updatefound', () => {
    const installing = registration.installing
    if (!installing) return
    installing.addEventListener('statechange', () => {
      if (installing.state === 'installed' && navigator.serviceWorker.controller) {
        markUpdateReady(installing)
      }
    })
  })
}

const resolveServiceWorkerUrl = (): string | null =>
  typeof document === 'undefined'
    ? null
    : document.querySelector<HTMLMetaElement>('meta[name="service-worker"]')?.content || null

const editorReady = ref<boolean | 'waiting'>()
let preparation = 0

export async function prepareOfflineEditor(checkOnly = false) {
  if (!resolveServiceWorkerUrl() || !('serviceWorker' in navigator)) {
    editorReady.value = false
    return
  }
  editorReady.value = undefined
  const attempt = ++preparation
  const channel = new MessageChannel()
  const finish = (ready: boolean | 'waiting') => {
    clearTimeout(timeout)
    channel.port1.close()
    if (attempt === preparation) editorReady.value = ready
  }
  // An older worker can still control this tab while an update waits.
  const timeout = setTimeout(() => finish(false), 30000)
  try {
    const registration = await navigator.serviceWorker.ready
    const worker = registration.waiting ?? registration.active
    if (!worker) return finish(false)
    channel.port1.onmessage = ({ data }) => {
      if (data !== true && data?.ready !== true) return finish(false)
      // An already open editor can lose connectivity before the next font is selected.
      if (data.fonts && !document.documentElement.hasAttribute('data-offline-launch')) {
        ensureFontStylesheet(`/assets/${data.fonts}`, 'offline')
      }
      finish(worker === registration.active ? true : 'waiting')
    }
    worker.postMessage(
      { type: 'PREPARE_EDITOR', checkOnly, locale: document.documentElement.lang.toLowerCase() },
      [channel.port2]
    )
  } catch {
    finish(false)
  }
}

async function registerServiceWorker() {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return
  const swUrl = resolveServiceWorkerUrl()
  if (!swUrl) return

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!shouldReloadOnControllerChange) {
      waitingWorker = null
      hasUpdate.value = false
      return
    }
    shouldReloadOnControllerChange = false
    // Edits can arrive after the reload request while the worker is activating.
    if (!updateBlocked.value) window.location.reload()
  })

  try {
    const registration = await navigator.serviceWorker.register(swUrl, {
      scope: '/',
      updateViaCache: 'none',
    })
    watchRegistration(registration)
  } catch {
    editorReady.value = false
  }
}

export function initPwa() {
  if (typeof window === 'undefined' || initialized) return
  initialized = true
  initLaunchQueue()
  isStandalone.value =
    window.matchMedia('(display-mode: standalone)').matches ||
    Boolean((navigator as Navigator & { standalone?: boolean }).standalone)
  safariInstallTarget.value = detectSafariInstallTarget()
  isOffline.value = !navigator.onLine

  window.addEventListener('online', () => {
    isOffline.value = false
  })
  window.addEventListener('offline', () => {
    isOffline.value = true
  })
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    installPrompt.value = event as BeforeInstallPromptEvent
  })
  window.addEventListener('appinstalled', () => {
    installPrompt.value = null
    isStandalone.value = true
    isInstallGuideOpen.value = false
  })

  if (document.readyState === 'complete') {
    void registerServiceWorker()
    return
  }
  window.addEventListener('load', () => void registerServiceWorker(), { once: true })
}

export function usePwa() {
  const canInstall = computed(
    () =>
      !isStandalone.value && (Boolean(installPrompt.value) || safariInstallTarget.value !== null)
  )

  async function promptInstall(): Promise<boolean> {
    const event = installPrompt.value
    if (!event) {
      if (safariInstallTarget.value && !isStandalone.value) isInstallGuideOpen.value = true
      return false
    }
    installPrompt.value = null
    try {
      await event.prompt()
      const choice = await event.userChoice
      return choice.outcome === 'accepted'
    } catch {
      return false
    }
  }

  function applyUpdate() {
    if (!waitingWorker || updateBlocked.value) return
    shouldReloadOnControllerChange = true
    hasUpdate.value = false
    waitingWorker.postMessage({ type: 'SKIP_WAITING' })
  }

  return {
    canInstall,
    editorReady,
    safariInstallTarget,
    isInstallGuideOpen,
    isOffline,
    hasUpdate: computed(() => hasUpdate.value && !updateBlocked.value),
    updateBlocked,
    promptInstall,
    applyUpdate,
  }
}
