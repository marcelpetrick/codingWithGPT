import type { Socket } from 'node:net'
import server from '@adonisjs/core/services/server'
import {
  link,
  mkdir,
  mkdtempDisposable,
  readFile,
  readdir,
  unlink,
  writeFile,
} from 'node:fs/promises'
import { join } from 'node:path'
import { existsSync } from 'node:fs'
import { build } from 'vite'
import app from '@adonisjs/core/services/app'
import { createDraftZineForUser } from '#tests/helpers/zine_fixtures'
import { UserFactory } from '#database/factories/user_factory'
import { getActiveTest } from '@japa/runner'
import type { TestContext } from '@japa/runner/core'
import type User from '#models/user'
import { chromium, type Page } from 'playwright'

export async function openPageCacheEditor(ctx: TestContext, user: User) {
  await ctx.browserContext.initiateSession({ domain: process.env.HOST })
  await ctx.browserContext.loginAs(user)
  // The default headless shell disables bfcache. Use a disposable full Chromium
  // profile and block the service worker so only a live document can return offline.
  const session = await chromium.launchPersistentContext('', {
    baseURL: `http://${process.env.HOST}:${process.env.PORT}`,
    channel: 'chromium',
    args: ['--enable-features=BackForwardCache'],
    ignoreDefaultArgs: ['--disable-back-forward-cache'],
    serviceWorkers: 'block',
  })
  ctx.cleanup(() => session.close())
  await session.addCookies(await ctx.browserContext.cookies())
  const page = await session.newPage()
  // A live development server socket prevents browser page caching.
  await page.routeWebSocket(/.*/, () => {})
  // flow-allow testing.md: visit uses the default browser. Navigate in the bfcache-enabled profile.
  await page.goto(ctx.route('localized.editor', { locale: 'en' }))
  return { page, session }
}

export async function waitForAppServiceWorker(page: Page) {
  const activeTest = getActiveTest()
  if (!activeTest) {
    throw new Error('waitForAppServiceWorker must be called inside a test')
  }

  activeTest.cleanup(async () => {
    if (page.isClosed()) {
      await page.context().setOffline(false)
      return
    }

    try {
      await page.evaluate(async () => {
        const sw = (
          globalThis.navigator as unknown as {
            serviceWorker?: {
              getRegistrations: () => Promise<Array<{ unregister: () => Promise<boolean> }>>
            }
          }
        ).serviceWorker
        const cacheStorage = (
          globalThis as unknown as {
            caches?: {
              keys: () => Promise<string[]>
              delete: (key: string) => Promise<boolean>
            }
          }
        ).caches

        if (sw) {
          const registrations = await sw.getRegistrations()
          await Promise.all(registrations.map((reg) => reg.unregister()))
        }

        if (cacheStorage) {
          const keys = await cacheStorage.keys()
          await Promise.all(keys.map((key) => cacheStorage.delete(key)))
        }
      })
    } catch {
      // Ignore teardown evaluation errors if the page already navigated away.
    }

    await page.context().setOffline(false)
  })

  await page.evaluate(async () => {
    const sw = (
      globalThis.navigator as unknown as {
        serviceWorker: {
          ready: Promise<unknown>
          controller: unknown
          addEventListener: (
            event: string,
            listener: () => void,
            options: { once: boolean }
          ) => void
        }
      }
    ).serviceWorker

    await sw.ready
    if (sw.controller) {
      return
    }

    await new Promise<void>((resolve) => {
      sw.addEventListener('controllerchange', () => resolve(), { once: true })
    })
  })
}

export async function prepareEnglishEditor({ visit, route }: TestContext) {
  const page = await visit(route('localized.editor', { locale: 'en' }))
  await waitForAppServiceWorker(page)
  await page.getByTestId('editor-file-menu').click()
  await page.assertVisible(page.getByText('Ready for offline editing', { exact: true }))
  await page.keyboard.press('Escape')
  return page
}

export async function prepareCloudEditor(ctx: TestContext) {
  const owner = await UserFactory.create()
  const draft = await createDraftZineForUser(owner, 'Private cover')
  await ctx.browserContext.initiateSession({ domain: process.env.HOST })
  await ctx.browserContext.loginAs(owner)
  const cloud = await ctx.visit(ctx.route('localized.zines.edit', { locale: 'en', id: draft.id }))
  await waitForAppServiceWorker(cloud)
  await cloud.getByTestId('editor-file-menu').click()
  await cloud.assertVisible(cloud.getByText('Ready for offline editing', { exact: true }))
  return cloud
}

export async function evictOfflineFiles(page: Page) {
  await page.evaluate(async () => {
    const { caches } = globalThis as unknown as {
      caches: { keys(): Promise<string[]>; delete(name: string): Promise<boolean> }
    }
    const keys = await caches.keys()
    await Promise.all(keys.map((key) => caches.delete(key)))
  })
}

export async function evictStarter(ctx: TestContext) {
  const page = await prepareEnglishEditor(ctx)
  await disconnectEditor(ctx)
  // Simulate the browser evicting an individual response while the worker remains installed.
  await page.evaluate(async () => {
    const storage = (
      globalThis as unknown as {
        caches: {
          keys(): Promise<string[]>
          open(name: string): Promise<{ delete(path: string): Promise<boolean> }>
        }
      }
    ).caches
    for (const name of await storage.keys()) {
      const cache = await storage.open(name)
      await cache.delete('/images/templates/photo-sunlit.webp')
    }
  })
  return page
}

// Japa serves development modules. Stage a real client build separately and
// expose only its hashed assets and offline index to the static middleware.
export async function serveOfflineBuild(release = '') {
  await using stage = await mkdtempDisposable(app.tmpPath('pwa-'))
  await build({
    mode: 'test',
    logLevel: 'error',
    build: {
      outDir: stage.path,
      ...(release
        ? { rolldownOptions: { output: { chunkFileNames: release + '-[name]-[hash].js' } } }
        : {}),
    },
  })
  const assets = app.publicPath('assets')
  await mkdir(assets, { recursive: true })
  const originals = new Map<string, Buffer>()
  const created: string[] = []
  async function restore() {
    for (const [path, data] of originals) await writeFile(path, data)
    await Promise.all(created.map((path) => unlink(path)))
  }
  try {
    for (const file of await readdir(stage.path)) {
      if (file !== 'offline.json' && !/\.(?:js|woff2|css|wasm)$/.test(file)) continue
      const path = join(assets, file)
      if (existsSync(path)) {
        if (file !== 'offline.json' && file !== 'offline-messages.js') continue
        originals.set(path, await readFile(path))
        await writeFile(path, await readFile(join(stage.path, file)))
        continue
      }
      await link(join(stage.path, file), path)
      created.push(path)
    }
    return restore
  } catch (error) {
    await restore()
    throw error
  }
}

// Firefox can report offline to the page while its worker still reaches localhost.
// Disconnect the isolated test origin too, so no HTTP response can mask a cache miss.
export async function disconnectEditor(ctx: TestContext) {
  const origin = server.getNodeServer()!
  const disconnect = (socket: Socket) => socket.destroy()
  const reconnect = async () => {
    origin.off('connection', disconnect)
    await ctx.browserContext.setOffline(false)
  }
  ctx.cleanup(reconnect)
  await ctx.browserContext.setOffline(true)
  origin.on('connection', disconnect)
  origin.closeAllConnections()
  return reconnect
}
