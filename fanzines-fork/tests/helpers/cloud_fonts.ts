import type { TestContext } from '@japa/runner/core'
import app from '@adonisjs/core/services/app'
import { UserFactory } from '#database/factories/user_factory'
import db from '@adonisjs/lucid/services/db'
import { saveToCloud } from '#tests/helpers/save_menu'
import string from '@adonisjs/core/helpers/string'
import { urlFor } from '@adonisjs/core/services/url_builder'
import { FREE_MAX_ASSET_BYTES_PER_USER } from '#values/zine_limits'
import { useFakeDisk } from '#tests/helpers/drive'
import { seedAssetsSummingToBytes } from '#tests/helpers/entitlement_fixtures'
import { createSampleZineDocument } from '#tests/helpers/zine_fixtures'
import {
  bold,
  fontLibrary,
  legacyFontLibrary,
  regular,
  withFontTable,
} from '#tests/helpers/my_fonts'
import { readAsGuest } from '#tests/helpers/publication'
import type { Data } from '../../.adonisjs/client/data.js'
import { sha256Hex } from '../../inertia/utils/sha256.js'
import type { ZineDocument, ZineDocumentV2 } from '../../types/fanzine.js'

export async function cloudFonts({
  email,
  bytes = regular,
}: { email?: string; bytes?: Buffer } = {}) {
  return cloudFontDraft(await fontLibrary({ email }), bytes)
}

async function cloudFontDraft(owner: Awaited<ReturnType<typeof fontLibrary>>, bytes: Buffer) {
  const digest = await sha256Hex(new Uint8Array(bytes))
  const session = string.uuid()
  const base = createSampleZineDocument()
  const title = base.pages[0].elements[0]
  if (title.type !== 'text') throw new Error('Expected cover text')
  title.fontFamily = 'fz-' + digest
  const document: ZineDocumentV2 = {
    ...base,
    schemaVersion: 2,
    fonts: {
      [digest]: {
        family: 'Source Code Pro',
        style: 'Regular',
        weight: 400,
        path: 'fonts/' + digest + '.ttf',
        bytes: bytes.length,
        notices: ['Copyright · SIL OFL'],
      },
    },
  }
  const draft = {
    ...owner,
    digest,
    document,
    session,
    stage(data = bytes, userId = owner.user.id, key = session, fields = ['file']) {
      const body = new FormData()
      body.set('uploadSession', key)
      body.set('expectedUserId', String(userId))
      for (const field of fields) body.append(field, new Blob([new Uint8Array(data)]), 'font.ttf')
      return owner.request(urlFor.post('zine_font_uploads.store').url, 'POST', body)
    },
    releaseFonts(key = session, expectedUserId = owner.user.id) {
      const { url } = urlFor.delete(
        'zine_font_uploads.destroy',
        { session: key },
        { qs: { expectedUserId } }
      )
      return owner.request(url, 'DELETE')
    },
    readFont: (id: number, sha256 = digest) =>
      owner.request(urlFor('zine_draft_fonts.show', { zine_id: id, sha256 }), 'GET'),
    saveFonts(id?: number, version = 1, key = session) {
      const body = new FormData()
      body.set('document', JSON.stringify(document))
      body.set('uploadSession', key)
      body.set('expectedUserId', String(owner.user.id))
      if (!id) return owner.request(urlFor.post('zines.store').url, 'POST', body)
      body.set('expectedVersion', String(version))
      return owner.request(urlFor.patch('zines.update', { id }).url, 'PATCH', body)
    },
    readDraft: (id: number) => owner.request(urlFor('zines.show', { id }), 'GET'),
  }
  return {
    ...draft,
    async readDraftData(id: number) {
      const response = await draft.readDraft(id)
      return ((await response.json()) as { data: { version: number; document: ZineDocument } }).data
    },
    async create() {
      const upload = await draft.stage()
      if (!upload.ok) throw new Error(await upload.text())
      const save = await draft.saveFonts()
      if (!save.ok) throw new Error(await save.text())
      return ((await save.json()) as { data: { id: number } }).data.id
    },
  }
}

export async function tryLegacyChecksumEdit() {
  const { owner, stored } = await legacyFontLibrary(regular)
  const draft = await cloudFontDraft(owner, stored)
  const { id } = await draft.createImageDraft()
  const before = await draft.readDraftData(id)
  const response = await draft.saveFonts(id)
  return { draft, id, before, response }
}

export function localizedFont() {
  return withFontTable('name', (names) => {
    // The only complete pair is French. The English style has higher priority by itself.
    const family = 6 + 20 * 12
    names.writeUInt16BE(0x40c, family + 4)
    const style = 6 + 22 * 12
    names.writeUInt16BE(0x40c, style + 4)
    names.writeUInt16BE(2, style + 6)
    const french = Buffer.from('Normal', 'utf16le').swap16()
    names.writeUInt16BE(french.length, style + 8)
    french.copy(names, names.readUInt16BE(4) + names.readUInt16BE(style + 10))
  })
}

export async function legacyLibraryFont() {
  useFakeDisk()
  const bytes = withFontTable('name', (names) => {
    // This fixture has a typographic family (16) and no typographic style (17).
    const row = 6 + 23 * 12
    names.writeUInt16BE(16, row + 6)
    const family = Buffer.from('Old Family', 'utf16le').swap16()
    names.writeUInt16BE(family.length, row + 8)
    family.copy(names, names.readUInt16BE(4) + names.readUInt16BE(row + 10))
  })
  const owner = await cloudFonts({ bytes })
  const added = await owner.add(bytes)
  if (!added.ok) throw new Error(await added.text())
  const [file] = await owner.fonts()
  // flow-allow flow-design-tests: only the previous release stored the lone typographic name.
  await db.transaction(async (trx) => {
    await trx
      .from('library_fonts')
      .where({ user_id: owner.user.id, font_file_id: file.id })
      .update({ family_key: 'old family' })
    await trx
      .from('font_files')
      .where({ user_id: owner.user.id, id: file.id })
      .update({ family: 'Old Family' })
  })
  return { owner, bytes }
}

export async function stageDraftReplacement() {
  useFakeDisk()
  const owner = await cloudFonts()
  const id = await owner.create()
  const digest = await sha256Hex(new Uint8Array(bold))
  const face = owner.document.fonts[owner.digest]
  owner.document.fonts = {
    [digest]: {
      ...face,
      style: 'Bold',
      weight: 700,
      path: 'fonts/' + digest + '.ttf',
      bytes: bold.length,
    },
  }
  const title = owner.document.pages[0].elements[0]
  if (title.type !== 'text') throw new Error('Expected cover text')
  title.fontFamily = 'fz-' + digest
  const staged = await owner.stage(bold)
  if (!staged.ok) throw new Error(await staged.text())
  return { owner, id, digest }
}

export async function replaceDraftFont() {
  const { owner, id, digest } = await stageDraftReplacement()
  const saved = await owner.saveFonts(id)
  if (!saved.ok) throw new Error(await saved.text())
  return { owner, id, digest }
}

export async function tryInvalidFontEdit(fault: string) {
  useFakeDisk()
  const owner = await cloudFonts()
  const id = await owner.create()
  const before = await owner.readDraftData(id)
  const face = owner.document.fonts[owner.digest]
  const text = owner.document.pages[0].elements[0]
  if (text.type !== 'text') throw new Error('Expected cover text')
  if (fault === 'wrong weight') face.weight++
  if (fault === 'wrong size') face.bytes++
  if (fault === 'legacy schema') Object.assign(owner.document, { schemaVersion: 1 })
  if (fault === 'wrong style') face.style = 'Bold'
  if (fault === 'wrong family') face.family = 'Another'
  if (fault === 'wrong format') face.path = face.path.replace('.ttf', '.otf')
  if (fault === 'unrelated face') text.fontFamily = 'Anton'
  if (fault === 'synthetic style') text.fontStyle = 'bold'
  if (fault === 'missing notice') face.notices = []
  if (fault === 'invalid path') face.path = '../private.ttf'
  if (fault === 'missing file') text.fontFamily = 'fz-' + '0'.repeat(64)
  const rejected = await owner.saveFonts(id)
  return { owner, id, before, rejected }
}

export async function concurrentFontRetries() {
  useFakeDisk()
  const owner = await cloudFonts()
  await seedAssetsSummingToBytes(owner.user, FREE_MAX_ASSET_BYTES_PER_USER - regular.length)
  const staged = await owner.stage()
  if (!staged.ok) throw new Error(await staged.text())
  const results = await Promise.all([owner.saveFonts(), owner.saveFonts(), owner.add(regular)])
  return { owner, results }
}

export async function competingFontEdits() {
  useFakeDisk()
  const owner = await cloudFonts()
  const id = await owner.create()
  const [keep, drop] = await Promise.all([owner.saveFonts(id), owner.save(undefined, id)])
  return { owner, id, keep, drop }
}

export async function fullFontStaging() {
  useFakeDisk()
  const owner = await cloudFonts()
  const mb = 1024 * 1024
  for (const size of [regular.length, 15 * mb, 14 * mb, 13 * mb, 8 * mb - regular.length]) {
    const file = Buffer.alloc(size)
    regular.copy(file)
    const upload = await owner.stage(file)
    if (!upload.ok) throw new Error(await upload.text())
  }
  return owner
}

export async function rejectedFontEdit() {
  useFakeDisk()
  const owner = await cloudFonts()
  const { id } = await owner.createImageDraft()
  const spare = await owner.createImageDraft()
  // Replacing the first image with the face puts the account one byte over quota.
  const projected = FREE_MAX_ASSET_BYTES_PER_USER + 1
  await seedAssetsSummingToBytes(owner.user, projected - regular.length - spare.bytes)
  const before = await owner.readDraftData(id)
  const upload = await owner.stage()
  if (!upload.ok) throw new Error(await upload.text())
  const rejected = await owner.saveFonts(id)
  if (rejected.status !== 422) throw new Error(`Expected quota rejection, got ${rejected.status}`)
  return { owner, id, spare, before, rejected, projected }
}

export async function removeLibraryFaceFromDraft() {
  useFakeDisk()
  const owner = await cloudFonts()
  const id = await owner.create()
  const added = await owner.add(regular)
  if (!added.ok) throw new Error(await added.text())
  const saved = await owner.save(undefined, id)
  if (!saved.ok) throw new Error(await saved.text())
  return { owner, id }
}

export async function republishWithPrivateFont() {
  useFakeDisk()
  const owner = await cloudFonts()
  const { id } = await owner.createImageDraft()
  const published = await owner.publish(id)
  const { data } = (await published.json()) as { data: Data.ZinePublication.Variants['forSharing'] }
  const original = await readAsGuest(data.sharePath)
  const staged = await owner.stage()
  if (!staged.ok) throw new Error(await staged.text())
  const edited = await owner.saveFonts(id)
  if (!edited.ok) throw new Error(await edited.text())
  const update = await owner.publish(id, undefined, { version: 2, revision: data.revision })
  return { update, original, path: data.sharePath }
}

export const samplePath = app.makePath('tests/fixtures/orbit.fanzine')

export async function saveOrbit({ browser, browserContext, visit, route, cleanup }: TestContext) {
  useFakeDisk()
  const author = await UserFactory.create()
  await browserContext.loginAs(author)
  const page = await visit(route('localized.editor', { locale: 'en' }))
  page.setDefaultTimeout(6000)
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.getByTestId('fanzine-file-input').setInputFiles(samplePath)
  await page.assertVisible(page.getByText('Opened Orbit', { exact: true }))
  await saveToCloud(page)
  await page.waitForURL(/\/zines\/\d+\/edit$/)
  await page.assertText(page.getByTestId('cloud-save-status'), 'Saved')
  const id = Number(new URL(page.url()).pathname.split('/').at(-2))
  return {
    page,
    async reopen() {
      const fresh = await browser.newContext({
        baseURL: 'http://' + process.env.HOST + ':' + process.env.PORT,
      })
      cleanup(() => fresh.close())
      await fresh.initiateSession({ domain: process.env.HOST })
      await fresh.loginAs(author)
      const second = await fresh.visit(route('localized.zines.edit', { locale: 'en', id }))
      second.setDefaultTimeout(6000)
      await second.setViewportSize({ width: 1440, height: 900 })
      return second
    },
  }
}
