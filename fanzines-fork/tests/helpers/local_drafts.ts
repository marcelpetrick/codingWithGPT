import { readFileSync } from 'node:fs'
import app from '@adonisjs/core/services/app'
import type { BrowserContext, Page } from 'playwright'

export async function seedBrowserDraft(
  page: Page,
  {
    owner = 'guest',
    title = 'Earlier draft',
    withPhoto = false,
  }: {
    owner?: 'guest' | 'account'
    title?: string
    withPhoto?: boolean
  } = {}
) {
  await page.getByLabel('Fanzine title', { exact: true }).waitFor()
  const pageIds = ['front-cover', 'p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'back-cover']
  const style = { backgroundColor: '#ffffff', texture: 'none' }
  const image = {
    src: 'blob:old-photo',
    fileName: 'cover.png',
    naturalWidth: 600,
    naturalHeight: 300,
  }
  const frame = { x: 10, y: 10, width: 120, height: 60, rotation: 0, opacity: 1 }
  const bytes = withPhoto ? [...readFileSync(app.makePath('tests/fixtures/blue-600x300.png'))] : []
  const snapshot = {
    elements: withPhoto
      ? {
          cover: { ...frame, ...image, type: 'image', id: 'cover', pageId: 'front-cover' },
          shape: {
            ...frame,
            type: 'rect',
            id: 'shape',
            pageId: 'p1',
            fill: '#ffffff',
            stroke: '#000000',
            strokeWidth: 0,
            fillImage: image,
          },
        }
      : {},
    pageElementIds: Object.fromEntries(
      pageIds.map((id) => [
        id,
        withPhoto && id === 'front-cover' ? ['cover'] : withPhoto && id === 'p1' ? ['shape'] : [],
      ])
    ),
    pageStyles: Object.fromEntries(pageIds.map((id) => [id, style])),
    selectedPageId: 'front-cover',
    exportGuides: true,
    exportSafeMargins: true,
    documentMeta: { title, createdAt: null },
  }
  // flow-allow flow-design-tests: only an older release can create this account draft, so seed the old IndexedDB record before reopening it through the editor.
  await page.evaluate(`new Promise((resolve, reject) => {
    const owner = localStorage.getItem('fanzines-draft-owner')
    if (${owner === 'account'} ? !owner?.startsWith('user:') : owner !== 'guest') {
      throw new Error('Expected a ${owner} draft owner')
    }
    const open = indexedDB.open('fanzines-local', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('drafts')
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const db = open.result
      const tx = db.transaction('drafts', 'readwrite')
      const drafts = tx.objectStore('drafts')
      drafts.put(${JSON.stringify(snapshot)}, owner)
      if (${withPhoto}) drafts.put([{key:'blob:old-photo',type:'image/png',bytes:new Uint8Array(${JSON.stringify(bytes)}).buffer}], [owner, 'images'])
      drafts.put(1, [owner, 'revision'])
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error)
      db.close()
    }
  })`)
}

export async function recoverBrowserDraft(page: Page, title = 'Earlier draft') {
  await page.getByRole('button', { name: 'Recover browser draft', exact: true }).click()
  await page.assertInputValue(page.getByTestId('editor-title-input'), title)
}

export async function recoverAccountDraft(page: Page) {
  await seedBrowserDraft(page, { owner: 'account' })
  await page.reload()
  await recoverBrowserDraft(page)
}

// This is the on-disk format from before Remixes stopped using the Google handoff store.
export async function seedLegacyHandoff(
  page: Page,
  record: {
    intent: 'remix' | 'owner_remix'
    bytes: number[]
  }
) {
  await page.evaluate(`new Promise((resolve, reject) => {
    const draft = ${JSON.stringify(record)}
    const name = 'fanzines-cloud-handoff'
    const key = crypto.randomUUID()
    const open = indexedDB.open(name, 1)
    open.onupgradeneeded = () => open.result.createObjectStore('drafts')
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const tx = open.result.transaction('drafts', 'readwrite')
      tx.objectStore('drafts').add({
        status: 'pending', ...draft, bytes: new Uint8Array(draft.bytes), savedAt: Date.now(),
      }, key)
      tx.oncomplete = () => {
        sessionStorage.setItem(name, key)
        resolve()
      }
      tx.onabort = () => reject(tx.error)
      open.result.close()
    }
  })`)
}

// flow-allow flow-design-tests: a successful editor action cannot reveal a forbidden IndexedDB read, so observe the browser storage boundary.
export async function watchEditorStorage(context: BrowserContext) {
  const databases: string[] = []
  await context.exposeFunction('recordDatabase', (name: string) => databases.push(name))
  await context.addInitScript(`
    for (const method of ['open', 'deleteDatabase', 'databases']) {
      const original = IDBFactory.prototype[method]
      if (!original) continue
      IDBFactory.prototype[method] = function (...args) {
        window.recordDatabase(args[0] ?? method)
        return original.apply(this, args)
      }
    }
  `)
  return databases
}
