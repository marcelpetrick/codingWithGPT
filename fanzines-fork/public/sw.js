// Stamped by the Adonis buildFinished hook.
const CACHE_VERSION = 'v5'
const STATIC = `fanzines-static-${CACHE_VERSION}`
// Preserve the last complete anonymous bundle across updates until a new
// editor has prepared successfully. This cache never contains server pages.
const EDITOR = 'fanzines-editor-v5'
const PUBLIC = `fanzines-public-${CACHE_VERSION}`
const MANIFEST = '/assets/offline.json'
const MESSAGES = '/assets/offline-messages.js'
try {
  self.importScripts(MESSAGES)
} catch {
  // The unbuilt test server can run without production assets.
}
const EDITOR_PATH = /^\/(?:(en|fr|pt-br)\/)?editor\/?$/
const PUBLIC_PATH =
  /^(?:\/|\/(?:en|fr|pt-br)\/?|(?:\/(?:en|fr|pt-br))?\/(?:templates|guide|privacy|terms)\/?)$/
const AUTH_PATH = /^(?:\/(?:en|fr|pt-br))?\/logout\/?$|^\/oauth\//
const STATIC_URLS = [
  '/offline.html',
  '/manifest.webmanifest',
  '/favicon.svg',
  '/apple-touch-icon.png',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
  '/images/fold-guide.webp',
  '/images/fold-guide-en.webp',
]

function anonymous(url, integrity = '') {
  return new Request(url, { credentials: 'omit', redirect: 'error', cache: 'no-cache', integrity })
}

function installedLaunch(url) {
  return ['pwa', 'pwa-file', 'pwa-shortcut'].includes(url.searchParams.get('source'))
}

async function clearOldCaches() {
  const keys = await caches.keys()
  await Promise.all(
    keys
      .filter((key) => key.startsWith('fanzines-') && ![STATIC, EDITOR, PUBLIC].includes(key))
      .map((key) => caches.delete(key))
  )
}

async function install() {
  const cache = await caches.open(STATIC)
  await cache.addAll(STATIC_URLS.map((url) => anonymous(url)))
  if (!self.registration.active) return

  // During an upgrade the old worker may not understand PREPARE_EDITOR.
  // Finish preparing before this worker waits for the old tabs to close.
  const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
  for (const client of clients) {
    const url = new URL(client.url)
    const editor = /^\/(?:(en|fr|pt-br)\/)?(?:editor|zines\/\d+\/edit)\/?$/.exec(url.pathname)
    if (!editor) continue
    await prepareEditor(editor[1] || (installedLaunch(url) ? undefined : 'es')).catch(() => false)
    return
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(install())
})

self.addEventListener('activate', (event) => {
  event.waitUntil(clearOldCaches().then(() => self.clients.claim()))
})

async function cachedEditor() {
  const cache = await caches.open(EDITOR)
  const saved = await cache.match(MANIFEST)
  const manifest = saved && (await saved.json())
  const available = new Set((await cache.keys()).map((request) => new URL(request.url).pathname))
  const shell = await caches.open(STATIC)
  const stored = new Set((await shell.keys()).map((request) => new URL(request.url).pathname))
  const missingStatic = STATIC_URLS.filter((url) => !stored.has(url))
  const canLaunch = manifest && Object.keys(manifest.resources).every((url) => available.has(url))
  const ready = canLaunch && missingStatic.length === 0
  return { cache, manifest, available, canLaunch, ready, shell, missingStatic }
}

async function prepareEditor(locale, checkOnly) {
  const { cache, manifest, available, ready, shell, missingStatic } = await cachedEditor()
  if (checkOnly || !self.navigator.onLine) return ready && manifest
  // Storage pressure can remove these without uninstalling the worker.
  if (missingStatic.length) await shell.addAll(missingStatic.map((url) => anonymous(url)))
  const response = await fetch(anonymous(MANIFEST))
  if (!response.ok) return false
  const next = await response.json()
  // Cache.addAll commits the batch atomically. Integrity also rejects a 200
  // sign-in page from a captive portal, or bytes from a different release.
  const missing = Object.entries(next.resources)
    .filter(([url, integrity]) => !available.has(url) || manifest?.resources[url] !== integrity)
    .map(([url, integrity]) => anonymous(url, integrity))
  if (missing.length) await cache.addAll(missing)
  await cache.put(MANIFEST, Response.json({ ...next, locale: locale || manifest?.locale || 'es' }))
  // Only prune when the release changes. Reopening this release must not
  // remove the previous one while an older tab may still need a lazy export.
  if (manifest && manifest.script !== next.script) {
    for (const url of available) {
      if (url === MANIFEST || next.resources[url] || manifest.resources[url]) continue
      await cache.delete(url)
    }
  }
  const prepared = await cachedEditor()
  return prepared.ready && prepared.manifest
}

self.addEventListener('message', (event) => {
  const data = event.data
  if (data?.type === 'SKIP_WAITING') {
    event.waitUntil(self.skipWaiting())
    return
  }
  if (data?.type !== 'PREPARE_EDITOR') return
  event.waitUntil(
    prepareEditor(data.locale, data.checkOnly)
      .catch(() => false)
      .then((manifest) =>
        event.ports[0].postMessage({ ready: Boolean(manifest), fonts: manifest?.fonts })
      )
  )
})

function editorResponse(manifest, url, locale) {
  const { locales, translations, styles, script } = manifest
  const selected =
    locales.find(({ code }) => code === locale) || locales.find((item) => item.isDefault)
  const page = JSON.stringify({
    component: 'editor',
    version: 'offline-' + script,
    url: url.pathname + url.search,
    props: {
      offlineStart: true,
      locale: selected.code,
      locales,
      translations: translations[selected.code],
      userPermissions: [],
      errors: {},
    },
    flash: {},
  }).replaceAll('<', '\\u003c')
  return new Response(
    `<!doctype html>
<html lang="${selected.language}" data-offline-launch>
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="service-worker" content="/sw.js">
<link rel="manifest" href="/manifest.webmanifest">
${styles.map((file) => `<link rel="stylesheet" href="/assets/${file}">`).join('')}
<script type="module" src="/assets/${script}"></script>
</head>
<body><script type="application/json" data-page="app">${page}</script><div id="app"></div></body></html>`,
    {
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
    }
  )
}

// A visited public page keeps its anonymous, server-rendered fallback. Never
// store the navigation response, cookies, query string or a partial Inertia visit.
async function preparePublicPage(path) {
  const cache = await caches.open(PUBLIC)
  const response = await fetch(path, { credentials: 'omit', cache: 'no-store', redirect: 'error' })
  if (!response.ok || response.headers.has('X-Inertia')) return
  if (response.headers.get('Content-Type')?.includes('text/html')) {
    const html = await response.text()
    await cache.put(
      path,
      new Response(html.replace('<html ', '<html data-offline-launch '), {
        headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
      })
    )
  }
}

async function staticAsset(request) {
  for (const cacheName of [EDITOR, STATIC, PUBLIC]) {
    const cached = await caches.match(request, { cacheName })
    if (cached) return cached
  }
  const asset = anonymous(request.url)
  const response = await fetch(asset)
  if (
    response.ok &&
    !response.headers.has('X-Inertia') &&
    !response.headers.get('Content-Type')?.includes('text/html')
  ) {
    const cache = await caches.open(PUBLIC)
    await cache.put(asset, response.clone()).catch(() => {})
    const keys = await cache.keys()
    if (keys.length > 120) await cache.delete(keys[0])
  }
  return response
}

async function navigation(request, url) {
  if (self.navigator.onLine) {
    try {
      return await fetch(request)
    } catch {
      // A connection to the network does not guarantee access to the site.
    }
  }
  const editor = EDITOR_PATH.exec(url.pathname)
  let locale = url.pathname.split('/')[1].toLowerCase()
  if (editor) {
    const { manifest, canLaunch } = await cachedEditor()
    locale = editor[1] || (installedLaunch(url) && manifest?.locale) || 'es'
    if (canLaunch) return editorResponse(manifest, url, locale)
  }
  if (PUBLIC_PATH.test(url.pathname)) {
    const page = await caches.match(url.pathname, { cacheName: PUBLIC })
    if (page) return page
  }
  const copy = self.offlineMessages?.[locale] || self.offlineMessages?.es
  const fallback = await caches.match('/offline.html', { cacheName: STATIC })
  if (fallback) {
    if (!copy?.lang || copy.lang === 'es') return fallback
    const html = await fallback.text()
    return new Response(html.replace('lang="es"', `lang="${copy.lang}"`), {
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
    })
  }
  // Storage eviction can remove the fallback page along with the editor.
  return new Response((editor ? copy?.missing : copy?.body) || 'Offline', {
    status: 503,
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  })
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  if (AUTH_PATH.test(url.pathname)) {
    event.waitUntil(Promise.all([clearOldCaches(), caches.delete(PUBLIC)]))
    return
  }
  if (request.method !== 'GET') return
  if (request.headers.has('X-Inertia')) {
    if (EDITOR_PATH.test(url.pathname) && !request.headers.has('X-Inertia-Partial-Data')) {
      // A full launch loses the in-memory Remix. Let the reader offer a download.
      if (url.searchParams.get('source') === 'remix') return
      // A full document launch keeps the guest editor out of the signed-in Vue session.
      event.respondWith(
        fetch(request).catch(
          () =>
            new Response(null, {
              status: 409,
              headers: { 'X-Inertia-Location': request.url },
            })
        )
      )
    }
    return
  }
  if (request.mode === 'navigate') {
    if (PUBLIC_PATH.test(url.pathname)) {
      event.waitUntil(preparePublicPage(url.pathname).catch(() => {}))
    }
    event.respondWith(navigation(request, url))
    return
  }
  if (url.search) return
  if (url.pathname === MESSAGES) {
    if (!self.offlineMessages) return
    event.respondWith(
      new Response(`self.offlineMessages = ${JSON.stringify(self.offlineMessages)}`, {
        headers: { 'Content-Type': 'text/javascript; charset=utf-8' },
      })
    )
    return
  }
  if (
    STATIC_URLS.includes(url.pathname) ||
    /^\/assets\/[\w.-]+\.(?:js|css|woff2|wasm)$/.test(url.pathname) ||
    /^\/images\/(?:house|templates)\/[\w-]+\.webp$/.test(url.pathname)
  ) {
    event.respondWith(staticAsset(request))
  }
})
