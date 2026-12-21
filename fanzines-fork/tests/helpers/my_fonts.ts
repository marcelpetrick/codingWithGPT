import type { TestContext } from '@japa/runner/core'
import type { Download, Page } from 'playwright'
import { timeTravel } from '@japa/runner'
import { DateTime } from 'luxon'
import ace from '@adonisjs/core/services/ace'
import db from '@adonisjs/lucid/services/db'
import PopulateFontFamilies from '#database/migrations/1797828246423_populate_library_font_families'
import PruneZineAssets from '#commands/prune_zine_assets'
import { UserFactory } from '#database/factories/user_factory'
import FontFile from '#models/font_file'
import type User from '#models/user'
import drive from '@adonisjs/drive/services/main'
import { FREE_MAX_ASSET_BYTES_PER_USER } from '#values/zine_limits'
import { grantProLifetime, seedAssetsSummingToBytes } from '#tests/helpers/entitlement_fixtures'
import { saveFile } from '#tests/helpers/save_menu'
import { TINY_PNG_BYTES } from '#tests/helpers/zine_fixtures'
import { useFakeDisk } from '#tests/helpers/drive'
import { createMinimalFanzineArchiveBytes } from '#tests/helpers/fanzine_inspect'
import { sha256Hex } from '../../inertia/utils/sha256.js'
import { createZipArchive, readZipArchive } from '../../inertia/utils/zip.js'
import { mkdtempSync, readFileSync, rmSync, truncateSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import app from '@adonisjs/core/services/app'
import { urlFor } from '@adonisjs/core/services/url_builder'
import { library } from '#tests/helpers/image_quota'
import type { Data } from '../../.adonisjs/client/data.js'
import type { ZineDocumentV2 } from '../../types/fanzine.js'

export const regular = readFileSync(app.makePath('tests/fixtures/fonts/SourceCodePro-Regular.ttf'))
export const boldItalic = readFileSync(
  app.makePath('tests/fixtures/fonts/SourceCodePro-BoldIt.ttf')
)
export const black = readFileSync(app.makePath('tests/fixtures/fonts/SourceCodePro-Black.ttf'))
export const alternateRegular = Buffer.concat([regular, Buffer.alloc(4)])
export const bold = readFileSync(app.makePath('tests/fixtures/fonts/SourceCodePro-Bold.ttf'))
export const italic = readFileSync(app.makePath('tests/fixtures/fonts/SourceCodePro-It.otf'))

export const otherFamily = readFileSync(app.makePath('tests/fixtures/fonts/Bangers-Regular.ttf'))

export const woff = readFileSync(
  new URL(import.meta.resolve('@fontsource/outfit/files/outfit-latin-400-normal.woff'))
)

export function fontCollection() {
  // TTC v1. The two sfnt directories use offsets relative to the collection start.
  const header = Buffer.alloc(20)
  header.write('ttcf')
  header.writeUInt32BE(0x00010000, 4)
  header.writeUInt32BE(2, 8)
  const faces = [Buffer.from(regular), Buffer.from(bold)]
  for (const [index, face] of faces.entries()) {
    const start = index === 0 ? header.length : header.length + regular.length
    header.writeUInt32BE(start, 12 + index * 4)
    for (const table of new Array(face.readUInt16BE(4)).keys()) {
      const offset = 12 + table * 16 + 8
      face.writeUInt32BE(start + face.readUInt32BE(offset), offset)
    }
  }
  return Buffer.concat([header, ...faces])
}

export const fontPickerViews = [
  {
    locale: 'en',
    edit: 'Edit the zine text',
    font: 'Font',
    style: 'Style',
    retry: 'Retry failed uploads',
    failed: 'Upload failed. Check your connection and account, then retry.',
    added: 'Font added.',
    name: 'My fonts',
    text: 'Text',
    settings: 'Settings',
    choose: 'Choose fonts',
    add: 'Add to My fonts',
  },
  {
    locale: 'es',
    edit: 'Editar texto del fanzine',
    font: 'Fuente',
    style: 'Estilo',
    retry: 'Reintentar subidas fallidas',
    failed: 'No se pudo subir la fuente. Comprueba tu conexión y tu cuenta y vuelve a intentarlo.',
    added: 'Fuente añadida.',
    name: 'Mis fuentes',
    text: 'Texto',
    settings: 'Ajustes',
    choose: 'Elegir fuentes',
    add: 'Añadir a Mis fuentes',
  },
  {
    locale: 'fr',
    edit: 'Modifier le texte du fanzine',
    font: 'Police',
    style: 'Style',
    retry: 'Réessayer les envois échoués',
    failed: 'Échec de l’envoi. Vérifiez votre connexion et votre compte, puis réessayez.',
    added: 'Police ajoutée.',
    name: 'Mes polices',
    text: 'Texte',
    settings: 'Réglages',
    choose: 'Choisir des polices',
    add: 'Ajouter à Mes polices',
  },
  {
    locale: 'pt-br',
    edit: 'Editar texto do fanzine',
    font: 'Fonte',
    style: 'Estilo',
    retry: 'Repetir envios com falha',
    failed: 'Falha no envio. Verifique a conexão e a conta e tente de novo.',
    added: 'Fonte adicionada.',
    name: 'Minhas fontes',
    text: 'Texto',
    settings: 'Ajustes',
    choose: 'Escolher fontes',
    add: 'Adicionar a Minhas fontes',
  },
].flatMap((strings) =>
  [
    { device: 'portrait', width: 390, height: 844 },
    { device: 'landscape', width: 844, height: 390 },
    { device: 'desktop', width: 1366, height: 768 },
  ].map((view) => ({ ...strings, ...view }))
)

export async function chooseLocalFont(
  { browser, browserContext, visit, route }: TestContext,
  row: (typeof fontPickerViews)[number],
  files?: string[]
) {
  const { locale, name, settings, text, choose, width, height } = row
  const user = await UserFactory.create()
  await browserContext.initiateSession({ domain: process.env.HOST })
  await browserContext.loginAs(user)
  const page = await visit(
    locale === 'es' ? route('editor') : route('localized.editor', { locale })
  )
  await page.setViewportSize({ width, height })
  const mobile = width < 1024
  await page.getByRole('button', { name: mobile ? '+ ' + text : text, exact: true }).click()
  if (mobile) await page.getByRole('button', { name: settings, exact: true }).click()
  const trigger = page.getByRole('button', { name, exact: true })
  await trigger.press('Enter')
  const dialog = page.getByRole('dialog', { name, exact: true })
  const picker = dialog.getByLabel(choose, { exact: true })
  await page.assertNotDisabled(picker)
  const tab =
    process.platform === 'darwin' && browser.browserType().name() === 'webkit' ? 'Alt+Tab' : 'Tab'
  if (!files) {
    await picker.setInputFiles(app.makePath('tests/fixtures/fonts/SourceCodePro-It.otf'))
    return { page, dialog, trigger, tab }
  }
  if (!mobile) {
    await page.keyboard.press(tab)
    await page.keyboard.press(tab)
    await page.assertVisible(picker.and(page.locator(':focus')))
  }
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    mobile ? dialog.getByText(choose, { exact: true }).click() : picker.press('Space'),
  ])
  await chooser.setFiles(files.map((file) => app.makePath('tests/fixtures/fonts', file)))
  return { page, dialog, trigger, tab }
}

export async function openCoverLibrary({ browserContext, visit, route }: TestContext, user: User) {
  await browserContext.initiateSession({ domain: process.env.HOST })
  await browserContext.loginAs(user)
  const page = await visit(route('localized.editor', { locale: 'en' }))
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.getByTestId('fanzine-file-input').setInputFiles({
    name: 'cover.fanzine',
    mimeType: 'application/zip',
    buffer: Buffer.from(
      createMinimalFanzineArchiveBytes({ title: 'Cover', coverText: 'From disk' })
    ),
  })
  await page.assertVisible(page.getByText('Opened Cover', { exact: true }))
  await page.getByTestId('active-page').click({ position: { x: 180, y: 125 } })
  await page.getByRole('button', { name: 'My fonts', exact: true }).press('Enter')
  const dialog = page.getByRole('dialog', { name: 'My fonts', exact: true })
  const picker = dialog.getByLabel('Choose fonts', { exact: true })
  await page.assertNotDisabled(picker)
  return {
    page,
    dialog,
    picker,
    choose: (buffer: Buffer) =>
      picker.setInputFiles({
        name: 'face.ttf',
        mimeType: 'font/ttf',
        buffer,
      }),
    async confirm() {
      await dialog.getByRole('checkbox').check()
      await dialog.getByRole('button', { name: 'Add to My fonts', exact: true }).click()
    },
  }
}

// WebKit can lose multipart bytes when Playwright routes a request. Interrupt
// the network boundary once and leave the browser in charge of file transfer.
export async function loseFontConnection(page: Page, when: 'before' | 'after') {
  await page.evaluate(
    ({ base, path, timing }) => {
      const send = globalThis.fetch
      globalThis.fetch = async (...args) => {
        const [input, options] = args
        if (options?.method !== 'POST' || new URL(String(input), base).pathname !== path)
          return send(...args)
        globalThis.fetch = send
        if (timing === 'after') await send(...args)
        throw new TypeError('Connection lost')
      }
    },
    { base: page.url(), path: urlFor.post('my_fonts.store').url, timing: when }
  )
}

export async function holdOlderFontLookup(ctx: TestContext, file: Buffer) {
  const owner = await libraryWithOlderStyle()
  const libraryView = await openCoverLibrary(ctx, owner.user)
  const { page, choose } = libraryView
  const release = Promise.withResolvers<void>()
  // Hold the real response before the editor sees it. WebKit can bypass a one-shot route.
  await page.exposeFunction('waitForOlderFonts', () => release.promise)
  await page.evaluate(
    ({ path, base }) => {
      const browser = globalThis as typeof globalThis & { waitForOlderFonts(): Promise<void> }
      const send = browser.fetch
      browser.fetch = async (...args) => {
        const [input] = args
        const url = new URL(input instanceof Request ? input.url : String(input), base)
        if (url.pathname !== path || url.searchParams.get('page') !== '2') return send(...args)
        browser.fetch = send
        const response = await send(...args)
        await browser.waitForOlderFonts()
        return response
      }
    },
    { path: urlFor('my_fonts.index'), base: page.url() }
  )
  await Promise.all([page.waitForRequest('**/my-fonts?*page=2*'), choose(file)])
  return { ...libraryView, release: release.resolve }
}

export async function submitFontFromCover(ctx: TestContext) {
  useFakeDisk()
  const user = await UserFactory.create()
  const { page, dialog, choose } = await openCoverLibrary(ctx, user)
  await choose(regular)
  await dialog
    .getByLabel('License and copyright notices', { exact: true })
    .fill('SIL Open Font License')
  await dialog.getByRole('checkbox').press('Space')
  const [upload] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.request().method() === 'POST' &&
        new URL(response.url()).pathname === urlFor.post('my_fonts.store').url
    ),
    dialog.getByRole('button', { name: 'Add to My fonts', exact: true }).press('Enter'),
  ])
  if (!upload.ok()) throw new Error(`Font upload failed with status ${upload.status()}`)
  return { page, dialog, user }
}

export async function downloadCoverWithFont(ctx: TestContext) {
  const { page, dialog } = await submitFontFromCover(ctx)
  await dialog.getByText('Font added.', { exact: true }).waitFor()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Font: Outfit', exact: true }).click()
  await page
    .getByRole('group', { name: 'My fonts', exact: true })
    .getByRole('option', { name: 'Source Code Pro', exact: true })
    .click({ timeout: 5000 })
  await page.assertVisible(
    page.getByRole('button', { name: 'Font: Source Code Pro Regular', exact: true })
  )
  const download = await saveFile(page)
  return download.path()
}

export async function libraryWithDamagedChecksum(bytes: Buffer) {
  useFakeDisk()
  const owner = await fontLibrary()
  await owner.add(bytes)
  const font = await FontFile.library(owner.user.id).firstOrFail()
  const stored = Buffer.from(bytes)
  stored[stored.readUInt32BE(stored.indexOf('head') + 8) + 8] ^= 1
  await drive.use().put(font.storageKey, stored)
  return { owner, font, stored }
}

export async function legacyFontLibrary(bytes: Buffer) {
  const { owner, font, stored } = await libraryWithDamagedChecksum(bytes)
  // flow-allow flow-design-tests: only the old uploader accepted this checksum and recorded the digest of these exact bytes.
  font.sha256 = await sha256Hex(stored)
  await font.save()
  return { owner, stored }
}

export async function openLegacyFontLibrary(ctx: TestContext, bytes: Buffer) {
  const { owner } = await legacyFontLibrary(bytes)
  return openCoverLibrary(ctx, owner.user)
}

export async function downloadCoverWithLegacyFont(ctx: TestContext, bytes: Buffer) {
  const { page } = await openLegacyFontLibrary(ctx, bytes)
  page.setDefaultTimeout(5000)
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Font: Outfit', exact: true }).click()
  await page.getByRole('option', { name: 'Source Code Pro', exact: true }).click()
  await page.getByRole('combobox', { name: 'Style', exact: true }).waitFor()
  return saveFile(page, 5000)
}

export async function reopenDownloadedCover(ctx: TestContext, download: Download) {
  const reopened = await ctx.visit(ctx.route('localized.editor', { locale: 'en' }))
  await reopened.setViewportSize({ width: 1440, height: 900 })
  await reopened.getByTestId('fanzine-file-input').setInputFiles({
    name: download.suggestedFilename(),
    mimeType: 'application/zip',
    buffer: readFileSync(await download.path()),
  })
  await reopened.assertVisible(reopened.getByText('Opened Cover', { exact: true }))
  await reopened.getByTestId('active-page').click({ position: { x: 180, y: 125 } })
  return reopened
}

export async function failCoverFont(ctx: TestContext) {
  useFakeDisk()
  const owner = await fontLibrary()
  await owner.add(bold)
  // Keep the failed network request observable to Playwright in WebKit.
  await ctx.browserContext.route('**/sw.js*', (request) => request.abort())
  const { page } = await openCoverLibrary(ctx, owner.user)
  await page.keyboard.press('Escape')
  const [font] = await owner.fonts()
  await page.route(
    new URL(ctx.route('my_fonts.show', { id: font.id }), page.url()).href,
    (request) => request.abort('connectionfailed'),
    { times: 1 }
  )
  const trigger = page.getByRole('button', { name: 'Font: Outfit', exact: true })
  await trigger.click()
  await page.getByRole('option', { name: 'Source Code Pro', exact: true }).click()
  await page
    .getByRole('alert')
    .filter({ hasText: 'Source Code Pro Bold' })
    .waitFor({ timeout: 5000 })
  return { page, trigger }
}

export async function openAddFont(ctx: TestContext) {
  useFakeDisk()
  const { user } = await fontLibrary()
  const { page, dialog } = await openCoverLibrary(ctx, user)
  await page.keyboard.press('Escape')
  const add = page.getByRole('button', { name: 'Add font', exact: true })
  await add.press('Enter')
  await dialog.waitFor()
  return { page, dialog, add }
}

export async function startCoverFont(
  ctx: TestContext,
  mobile = false,
  endpoint: 'my_fonts.show' | 'font_notices.show' = 'my_fonts.show'
) {
  useFakeDisk()
  const owner = await fontLibrary()
  await owner.add(bold)
  await ctx.browserContext.route('**/sw.js*', (request) => request.abort())
  const { page } = await openCoverLibrary(ctx, owner.user)
  await page.keyboard.press('Escape')
  const [font] = await owner.fonts()
  const release = Promise.withResolvers<void>()
  page.setDefaultTimeout(5000)
  ctx.cleanup(() => release.resolve())
  const url = new URL(ctx.route(endpoint, { id: font.id }), page.url()).href
  await page.route(url, async (request) => {
    await release.promise
    await request.continue()
  })
  if (mobile) {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.getByRole('button', { name: 'Edit', exact: true }).press('Enter')
  } else {
    await page.getByTestId('active-page').dblclick({ position: { x: 180, y: 125 } })
  }
  await page.getByLabel('Edit the zine text', { exact: true }).fill('Live copy')
  if (mobile) await page.getByRole('button', { name: 'Settings', exact: true }).press('Enter')
  await page.getByRole('button', { name: 'Font: Outfit', exact: true }).click()
  const [request] = await Promise.all([
    page.waitForRequest(url),
    page.getByRole('option', { name: 'Source Code Pro', exact: true }).click(),
  ])
  await page.getByText('Working…', { exact: true }).waitFor({ timeout: 5000 })
  return { page, release, request }
}

async function openCoverWithLongNotices(ctx: TestContext, user: User) {
  const entries = await readZipArchive(readFileSync(app.makePath('tests/fixtures/orbit.fanzine')))
  const json = entries.find((entry) => entry.name === 'zine.json')!
  const document = JSON.parse(new TextDecoder().decode(json.data))
  const coverId = document.pages[0].elements[0].fontFamily.slice(3)
  // Keep the existing notices just below the reader limit without highly compressible padding.
  const notice = regular.subarray(0, 48000).toString('base64')
  document.fonts[coverId].notices = Array(32).fill(notice)
  json.data = new TextEncoder().encode(JSON.stringify(document))
  await ctx.browserContext.initiateSession({ domain: process.env.HOST })
  await ctx.browserContext.loginAs(user)
  const page = await ctx.visit(ctx.route('localized.editor', { locale: 'en' }))
  page.setDefaultTimeout(5000)
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.getByTestId('fanzine-file-input').setInputFiles({
    name: 'orbit.fanzine',
    mimeType: 'application/zip',
    buffer: Buffer.from(createZipArchive(entries)),
  })
  await page.getByText('Opened Orbit', { exact: true }).waitFor()
  return page
}

export async function submitMixedFamilies(ctx: TestContext) {
  useFakeDisk()
  const { page, dialog, picker } = await openCoverLibrary(ctx, await UserFactory.create())
  await picker.setInputFiles([
    app.makePath('tests/fixtures/fonts/SourceCodePro-Regular.ttf'),
    app.makePath('tests/fixtures/fonts/Bangers-Regular.ttf'),
    app.makePath('tests/fixtures/fonts/SourceCodePro-Bold.ttf'),
  ])
  await dialog.getByRole('checkbox').nth(0).check()
  await dialog.getByRole('checkbox').nth(1).check()
  await dialog.getByRole('checkbox').nth(2).check()
  await dialog.getByRole('button', { name: 'Add to My fonts', exact: true }).click()
  return { page, dialog }
}

export async function openFontUpgrade(ctx: TestContext) {
  useFakeDisk()
  const owner = await fontLibrary()
  await owner.add(regular)
  const { page, dialog, choose, confirm } = await openCoverLibrary(ctx, owner.user)
  await choose(otherFamily)
  await confirm()
  const [pro] = await Promise.all([
    page.waitForEvent('popup', { timeout: 5000 }),
    dialog.getByRole('link', { name: 'Upgrade to Pro', exact: true }).click(),
  ])
  return { page, dialog, pro }
}

export async function tryFontFromCover(
  ctx: TestContext,
  { outcome, message }: { outcome: string; message: string }
) {
  useFakeDisk()
  const owner = await fontLibrary()
  if (outcome === 'storage')
    await seedAssetsSummingToBytes(owner.user, FREE_MAX_ASSET_BYTES_PER_USER)
  if (outcome === 'duplicate' || outcome === 'family') await owner.add(regular)
  const { page, dialog, choose, confirm } = await openCoverLibrary(ctx, owner.user)
  if (outcome === 'invalid') {
    await choose(Buffer.from('bad'))
  } else {
    await choose(outcome === 'family' ? otherFamily : regular)
    if (outcome !== 'duplicate') await confirm()
  }
  await dialog.getByText(message, { exact: true }).waitFor()
  await page.keyboard.press('Escape')
  return page
}

export async function pruneDuringFontUpload(ctx: TestContext, dryRun: boolean) {
  const fake = useFakeDisk()
  const owner = await fontLibrary()
  ace.ui.switchMode('raw')
  ctx.cleanup(() => ace.ui.switchMode('normal'))
  const command = await ace.create(PruneZineAssets, dryRun ? ['--dry-run', '--json'] : ['--json'])
  const disk = drive.use()
  const put = disk.put.bind(disk)
  const written: string[] = []
  disk.put = async (...args) => {
    // Finish the write only after pruning has had a chance to claim the pending key.
    timeTravel('48h')
    await command.exec()
    await put(...args)
    written.push(args[0])
  }
  try {
    const result = await owner.add(regular)
    command.assertSucceeded()
    return { fake, owner, key: written[0], result }
  } finally {
    disk.put = put
  }
}

export async function interruptFontUpload() {
  const fake = useFakeDisk()
  const owner = await fontLibrary()
  const disk = drive.use()
  const put = disk.put.bind(disk)
  const remove = disk.delete.bind(disk)
  const written: string[] = []
  disk.put = async (...args) => {
    await put(...args)
    written.push(args[0])
    throw new Error('Connection lost after write')
  }
  disk.delete = async () => {
    throw new Error('Storage unavailable')
  }
  try {
    const response = await owner.add(regular)
    return { fake, owner, response, key: written[0] }
  } finally {
    disk.put = put
    disk.delete = remove
  }
}

export async function retryFontAtCapacity() {
  useFakeDisk()
  const owner = await fontLibrary()
  await seedAssetsSummingToBytes(owner.user, FREE_MAX_ASSET_BYTES_PER_USER - regular.length)
  const results = await Promise.all([owner.add(regular), owner.add(regular)])
  return { owner, results }
}

export async function libraryWithOlderStyle() {
  useFakeDisk()
  const owner = await fontLibrary()
  const original = await owner.add(regular)
  if (!original.ok) throw new Error('Could not add Regular')
  for (const index of new Array(50).keys()) {
    const response = await owner.add(namedFont('Source Code Pro', `Style${index + 1}`))
    if (!response.ok) throw new Error('Could not fill the first library page')
  }
  return owner
}

export async function raceFontVersions() {
  useFakeDisk()
  const owner = await fontLibrary()
  const versions = [regular, alternateRegular]
  const responses = await Promise.all(versions.map((file) => owner.add(file)))
  return { owner, versions, responses }
}

export async function uploadConflictingStyle() {
  useFakeDisk()
  const owner = await fontLibrary()
  const original = await owner.add(regular)
  if (!original.ok) throw new Error('Could not prepare an occupied style')
  const conflict = await owner.add(alternateRegular)
  return { owner, conflict }
}

export async function fontLibrary({ email }: { email?: string } = {}) {
  const owner = await library(email)
  const expectedUserId = owner.user.id
  const list = (filter: { families?: boolean; familyOf?: number } = {}) =>
    owner.request(urlFor('my_fonts.index', {}, { qs: { expectedUserId, ...filter } }), 'GET')
  return {
    ...owner,
    list,
    async usage() {
      const quota = await owner.quota()
      return quota.usedBytes.raw
    },
    read: (id: number) => owner.request(urlFor('my_fonts.show', { id }), 'GET'),
    async fonts(filter?: Parameters<typeof list>[0]) {
      const response = await list(filter)
      const { data } = (await response.json()) as { data: Data.FontFile[] }
      return data
    },
    add(
      bytes: Buffer,
      {
        confirmed = true,
        account = expectedUserId,
        notices = 'Copyright · SIL OFL',
        extraField = '',
      } = {}
    ) {
      const form = new FormData()
      form.set('expectedUserId', String(account))
      if (confirmed) form.set('packaging', 'yes')
      if (notices) form.set('notices', notices)
      form.set(
        'file',
        new Blob([new Uint8Array(bytes)]),
        bytes === italic ? 'style.otf' : 'style.ttf'
      )
      if (extraField) form.append(extraField, new Blob([new Uint8Array(bold)]), 'bold.ttf')
      return owner.request(urlFor.post('my_fonts.store').url, 'POST', form)
    },
  }
}

// Keep table and file checksums consistent when exercising deeper format checks.
export function withFontTable(tag: string, change: (table: Buffer) => void) {
  const bytes = Buffer.from(regular)
  const record = bytes.indexOf(tag)
  const start = bytes.readUInt32BE(record + 8)
  const length = bytes.readUInt32BE(record + 12)
  change(bytes.subarray(start, start + length))
  const checksum = Array.from({ length: Math.ceil(length / 4) }, (_, index) =>
    bytes.readUInt32BE(start + 4 * index)
  ).reduce((sum, word) => sum + word, 0)
  bytes.writeUInt32BE(checksum >>> 0, record + 4)
  const adjustment = bytes.readUInt32BE(bytes.indexOf('head') + 8) + 8
  bytes.writeUInt32BE(0, adjustment)
  const sum = Array.from({ length: bytes.length / 4 }, (_, index) =>
    bytes.readUInt32BE(index * 4)
  ).reduce((total, word) => total + word, 0)
  bytes.writeUInt32BE((0xb1b0afba - sum) >>> 0, adjustment)
  return bytes
}

export function namedFont(family: string, style: string) {
  return withFontTable('name', (names) => {
    // Pad the fixture's UTF-16BE names to preserve the offsets of subsequent records.
    for (const [original, value] of [
      ['Source Code Pro', family],
      ['Regular', style],
    ]) {
      const offset = names.indexOf(Buffer.from(original, 'utf16le').swap16())
      if (offset < 0 || value.length > original.length) throw new Error('Invalid fixture name')
      Buffer.from(value.padEnd(original.length), 'utf16le').swap16().copy(names, offset)
    }
  })
}

export async function pagedFontLibrary() {
  useFakeDisk()
  const owner = await fontLibrary()
  await grantProLifetime(owner.user)
  await owner.add(bold)
  for (const index of new Array(50).keys()) {
    await owner.add(namedFont(`Family ${index}`, 'Regular'))
  }
  return owner
}

export async function migrateExistingFontLibraries() {
  const first = await fontLibrary()
  const second = await fontLibrary({ email: 'second@example.com' })
  await grantProLifetime(first.user)

  // The migration reads newest first. Only the second batch has Serif, and
  // its older Mono must not replace the Bold face from the first batch.
  const older = [
    { id: 1, user_id: first.user.id, family: 'Mono', style: 'Light' },
    { id: 2, user_id: first.user.id, family: 'Serif', style: 'Regular' },
  ]
  const newer = [
    ...Array.from({ length: 498 }, (_, i) => ({
      id: i + 3,
      user_id: first.user.id,
      family: 'Mono',
      style: `Style ${i}`,
    })),
    { id: 501, user_id: first.user.id, family: 'Mono', style: 'Bold' },
    { id: 502, user_id: second.user.id, family: 'Mono', style: 'Italic' },
  ]

  const createdAt = DateTime.now().toSQL()
  // flow-allow flow-design-tests: current uploads run the trigger, so seed the old memberships before replaying the migration.
  await db.transaction(async (trx) => {
    await new PopulateFontFamilies(trx, 'populate_library_font_families').execDown()
    for (const faces of [older, newer]) {
      await trx.table('font_files').multiInsert(
        faces.map((face) => ({
          ...face,
          sha256: face.id.toString(16).padStart(64, '0'),
          storage_key: `fonts/${face.user_id}/${face.id}.ttf`,
          bytes: regular.length,
          weight: 400,
          created_at: createdAt,
        }))
      )
      await trx.table('library_fonts').multiInsert(
        faces.map((face) => ({
          user_id: face.user_id,
          font_file_id: face.id,
          family_key: face.family.toLowerCase(),
          style_key: face.style.toLowerCase(),
        }))
      )
    }
    await new PopulateFontFamilies(trx, 'populate_library_font_families').execUp()
  })
  return { first, second }
}

export async function pickWhileLoadingOlderFaces(ctx: TestContext, older: Buffer, newer: Buffer) {
  useFakeDisk()
  const owner = await fontLibrary()
  await owner.add(older)
  for (const index of new Array(49).keys()) {
    await owner.add(namedFont('Source Code Pro', `Style${index}`))
  }
  await owner.add(newer)
  await ctx.browserContext.route('**/sw.js*', (request) => request.abort())
  const { page } = await openCoverLibrary(ctx, owner.user)
  page.setDefaultTimeout(5000)
  await page.keyboard.press('Escape')
  const release = Promise.withResolvers<void | 'fail'>()
  ctx.cleanup(() => release.resolve())
  const second = '**/my-fonts?*familyOf=*page=2'
  await page.route(
    second,
    async (request) => {
      if ((await release.promise) === 'fail') return request.abort('connectionfailed')
      await request.continue()
    },
    { times: 1 }
  )
  await page.getByRole('button', { name: 'Font: Outfit', exact: true }).click()
  await Promise.all([
    page.waitForRequest(second),
    page.getByRole('option', { name: 'Source Code Pro', exact: true }).click(),
  ])
  return { page, release }
}

export async function pickFamilyByKeyboard(
  ctx: TestContext,
  faces = [bold, italic, boldItalic, black, regular]
) {
  useFakeDisk()
  const owner = await fontLibrary()
  for (const face of faces) await owner.add(face)
  const { page } = await openCoverLibrary(ctx, owner.user)
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Font: Outfit', exact: true }).press('ArrowDown')
  const family = page.getByRole('option', { name: 'Source Code Pro', exact: true })
  await family.waitFor({ timeout: 5000 })
  await page.keyboard.press('Home')
  await family.and(page.locator(':focus')).press('Enter')
  const style = page.getByRole('combobox', { name: 'Style', exact: true })
  await style.waitFor({ timeout: 5000 })
  return { page, style }
}

export async function openOrbitWithFullLibrary(ctx: TestContext) {
  useFakeDisk()
  const owner = await fontLibrary()
  await owner.add(regular)
  await owner.add(bold)
  const originalFonts = await owner.fonts()
  await ctx.browserContext.route('**/sw.js*', (request) => request.abort())
  await ctx.browserContext.initiateSession({ domain: process.env.HOST })
  await ctx.browserContext.loginAs(owner.user)
  const page = await ctx.visit(ctx.route('localized.editor', { locale: 'en' }))
  page.setDefaultTimeout(5000)
  await page.setViewportSize({ width: 1440, height: 900 })
  const orbit = app.makePath('tests/fixtures/orbit.fanzine')
  await page.getByTestId('fanzine-file-input').setInputFiles(orbit)
  await page.assertVisible(page.getByText('Opened Orbit', { exact: true }))
  return { page, owner, library: originalFonts, orbit }
}

export async function switchToBundledRegular(ctx: TestContext) {
  const setup = await openOrbitWithFullLibrary(ctx)
  const { page } = setup
  // Orbit carries Source Code Pro Regular (OTF). My fonts has its own Regular
  // (TTF) plus the Bold face that matches the original Space Mono title.
  const release = Promise.withResolvers<void>()
  await page.route('**/my-fonts?*', async (request) => {
    await release.promise
    await request.continue()
  })
  try {
    await page.getByTestId('active-page').dblclick({ position: { x: 180, y: 125 } })
    await page.getByLabel('Edit the zine text', { exact: true }).fill('Été')
    await page.getByRole('button', { name: 'Font: Space Mono Bold', exact: true }).click()
    await page
      .getByRole('group', { name: 'In this file', exact: true })
      .getByRole('option', { name: 'Source Code Pro', exact: true })
      .click()
  } finally {
    release.resolve()
  }
  const style = page.getByRole('combobox', { name: 'Style', exact: true })
  await page.assertVisible(
    page.getByRole('button', { name: 'Font: Source Code Pro Bold', exact: true })
  )
  await style.selectOption({ label: 'Regular' })
  await page.assertVisible(
    page.getByRole('button', { name: 'Font: Source Code Pro Regular', exact: true })
  )
  const entries = await readZipArchive(readFileSync(setup.orbit))
  const json = entries.find((entry) => entry.name === 'zine.json')!
  const { fonts }: ZineDocumentV2 = JSON.parse(new TextDecoder().decode(json.data))
  const [id, face] = Object.entries(fonts).find(
    ([, font]) => font.family === 'Source Code Pro' && font.style === 'Regular'
  )!
  const bundled = entries.find((entry) => entry.name === face.path)!
  return { ...setup, bundledId: id, bundledBytes: bundled.data }
}

export async function undoFontChange(ctx: TestContext) {
  useFakeDisk()
  const owner = await fontLibrary()
  await owner.add(bold)
  const { page } = await openCoverLibrary(ctx, owner.user)
  await page.keyboard.press('Escape')
  await page.getByTestId('active-page').dblclick({ position: { x: 180, y: 125 } })
  const text = page.getByLabel('Edit the zine text', { exact: true })
  await text.fill('i'.repeat(42))
  await text.press('Control+Enter')
  await page.getByRole('button', { name: 'Font: Outfit', exact: true }).click()
  await page.getByRole('option', { name: 'Source Code Pro', exact: true }).click()
  await page.assertVisible(
    page.getByRole('button', { name: 'Font: Source Code Pro Bold', exact: true })
  )
  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  return page
}

export const alternateFaces = [
  { label: 'Black', bytes: black, format: 'ttf' },
  { label: 'Bold Italic', bytes: boldItalic, format: 'ttf' },
  { label: 'Italic', bytes: italic, format: 'otf' },
]

export async function downloadAlternateFace(ctx: TestContext, label: string) {
  const { page, style } = await pickFamilyByKeyboard(ctx)
  await style.selectOption({ label })
  await page.getByRole('button', { name: 'Font: Source Code Pro ' + label, exact: true }).waitFor()
  const download = await saveFile(page)
  return download.path()
}

export async function switchStyleWhileTyping(
  { browser, cleanup, route }: TestContext,
  row: (typeof fontPickerViews)[number]
) {
  useFakeDisk()
  const owner = await fontLibrary()
  await owner.add(bold)
  await owner.add(regular)
  const mobile = row.device !== 'desktop'
  const session = await browser.newContext({
    baseURL: `http://${process.env.HOST}:${process.env.PORT}`,
    viewport: { width: row.width, height: row.height },
    hasTouch: mobile,
    isMobile: mobile && browser.browserType().name() !== 'firefox',
  })
  cleanup(() => session.close())
  await session.initiateSession({ domain: process.env.HOST })
  await session.loginAs(owner.user)
  const page = await session.visit(
    row.locale === 'es' ? route('editor') : route('localized.editor', { locale: row.locale })
  )
  page.setDefaultTimeout(5000)
  const add = page.getByRole('button', {
    name: mobile ? '+ ' + row.text : row.text,
    exact: true,
  })
  if (mobile) await add.tap()
  else await add.press('Enter')
  const text = page.getByLabel(row.edit, { exact: true })
  await text.fill('Año · Été · Edição')
  if (mobile) await page.getByRole('button', { name: row.settings, exact: true }).tap()
  const trigger = page.getByRole('button', { name: row.font + ': Outfit', exact: true })
  if (mobile) await trigger.tap()
  else await trigger.press('ArrowDown')
  const family = page
    .getByRole('group', { name: row.name, exact: true })
    .getByRole('option', { name: 'Source Code Pro', exact: true })
  await family.waitFor()
  if (mobile) await family.tap()
  else {
    await page.keyboard.press('Home')
    await family.and(page.locator(':focus')).press('Enter')
  }
  const style = page.getByRole('combobox', { name: row.style, exact: true })
  await style.selectOption({ label: 'Bold' })
  const selected = page.getByRole('button', {
    name: row.font + ': Source Code Pro Bold',
    exact: true,
  })
  return { page, text, selected }
}

export async function changeTextBoxWhileLoading(ctx: TestContext) {
  const { page, release, request } = await startCoverFont(ctx)
  const text = page.getByLabel('Edit the zine text', { exact: true })
  await text.press('Control+Enter')
  await page.getByRole('button', { name: 'Text', exact: true }).click()
  await text.fill('Another box')
  release.resolve()
  const response = await request.response()
  await response?.finished()
  return page
}

async function tryOversizedFont(page: Page, family: string) {
  await page.getByRole('button', { name: 'Font: Outfit', exact: true }).click()
  await page
    .getByRole('group', { name: 'My fonts', exact: true })
    .getByRole('option', { name: family, exact: true })
    .click({ timeout: 5000 })
  await page.getByText('Working…', { exact: true }).waitFor({ state: 'hidden', timeout: 10000 })
}

export async function exceedTextHeight(ctx: TestContext) {
  useFakeDisk()
  const owner = await fontLibrary()
  await owner.add(bold)
  const { page } = await openCoverLibrary(ctx, owner.user)
  page.setDefaultTimeout(5000)
  await page.keyboard.press('Escape')
  await page.getByTestId('active-page').dblclick({ position: { x: 180, y: 125 } })
  const text = page.getByLabel('Edit the zine text', { exact: true })
  // 18 letters fit on a line in Source Code Pro, more than twice that in Outfit.
  await text.fill('i'.repeat(5100))
  await text.press('Control+Enter')
  await tryOversizedFont(page, 'Source Code Pro')
  return page
}

export async function exceedDocumentSize(ctx: TestContext) {
  useFakeDisk()
  const owner = await fontLibrary()
  await owner.add(otherFamily, { notices: 'N'.repeat(64000) })
  const page = await openCoverWithLongNotices(ctx, owner.user)
  await page.getByRole('button', { name: 'Text', exact: true }).click()
  await tryOversizedFont(page, 'Bangers')
  return page
}

export async function exceedArchiveSize(ctx: TestContext) {
  useFakeDisk()
  const owner = await fontLibrary()
  const bytes = Buffer.alloc(15 * 1024 * 1024)
  regular.copy(bytes)
  await owner.add(bytes)
  const { page } = await openCoverLibrary(ctx, owner.user)
  await page.keyboard.press('Escape')
  const dir = mkdtempSync(join(tmpdir(), 'font-budget-'))
  ctx.cleanup(() => rmSync(dir, { recursive: true, force: true }))
  const images = [28, 29, 30].map((size) => {
    const path = join(dir, size + '.png')
    writeFileSync(path, TINY_PNG_BYTES)
    truncateSync(path, size * 1024 * 1024)
    return path
  })
  await page.getByTestId('image-file-input').setInputFiles(images)
  await page.getByText('Large images', { exact: true }).waitFor({ timeout: 10000 })
  await page.getByRole('button', { name: 'Text', exact: true }).click()
  await tryOversizedFont(page, 'Source Code Pro')
  return page
}

export async function exceedLimitWhileTyping(ctx: TestContext) {
  useFakeDisk()
  const owner = await fontLibrary()
  await owner.add(otherFamily, { notices: 'N'.repeat(36000) })
  await ctx.browserContext.route('**/sw.js*', (request) => request.abort())
  const page = await openCoverWithLongNotices(ctx, owner.user)
  await page.getByRole('tab', { name: 'Layouts', exact: true }).click()
  await page.getByTestId('layout-category-visual').click()
  await page
    .getByRole('button', { name: 'Add Photo & caption to the front cover', exact: true })
    .click()
  await page
    .getByTestId('canvas-add-dock')
    .getByRole('button', { name: 'Text', exact: true })
    .click()
  const text = page.getByLabel('Edit the zine text', { exact: true })
  await text.fill('Short copy')
  const trigger = page.getByRole('button', { name: 'Font: Outfit', exact: true })
  await trigger.click()
  // Hold the original image read after the candidate cover has been drawn.
  const release = Promise.withResolvers<void>()
  ctx.cleanup(() => release.resolve())
  const photo = '**/images/templates/photo-street.webp'
  await page.route(
    photo,
    async (request) => {
      await release.promise
      await request.continue()
    },
    { times: 1 }
  )
  await Promise.all([
    page.waitForRequest(photo),
    page
      .getByRole('group', { name: 'My fonts', exact: true })
      .getByRole('option', { name: 'Bangers', exact: true })
      .click(),
  ])
  // This text fits by itself. With the new notices it exceeds 2 MiB.
  const latest = 'é'.repeat(6000)
  await text.fill(latest)
  release.resolve()
  await page
    .getByText('This file exceeds an archive limit. Try fewer images or less page content.', {
      exact: true,
    })
    .waitFor()
  return { page, text, latest, trigger }
}
