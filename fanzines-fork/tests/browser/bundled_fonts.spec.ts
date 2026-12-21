import {
  downloadOfflineLettering,
  facingPageInk,
  lettering,
  reviewOfflineLettering,
  previewPixels,
} from '#tests/helpers/font_exports'
import { test } from '@japa/runner'
import { readFileSync } from 'node:fs'
import app from '@adonisjs/core/services/app'
import {
  disconnectEditor,
  prepareEnglishEditor,
  serveOfflineBuild,
  waitForAppServiceWorker,
} from '#tests/helpers/pwa'
import { discardLocalDraft } from '#tests/helpers/draft_backup'
import testUtils from '@adonisjs/core/services/test_utils'
import { useFakeGoogleOAuth } from '#tests/helpers/fake_google_oauth'
import { UserFactory } from '#database/factories/user_factory'
import { chooseReplacement, importToMyFanzines, openSavedDraft } from '#tests/helpers/cloud_editor'
import { inspectFanzineArchive } from '#tests/helpers/fanzine_inspect'
import {
  downloadByShortcut,
  saveFile,
  recordProjectWrites,
  saveToCloud,
} from '#tests/helpers/save_menu'
import { sha256Hex } from '../../inertia/utils/sha256.js'
import { createZipArchive, readZipArchive } from '../../inertia/utils/zip.js'

const samplePath = app.makePath('tests/fixtures/orbit.fanzine')
const localOnly =
  'Open the file while signed in and choose Save to cloud to keep its bundled fonts.'

test.group('Bundled fonts', (group) => {
  group.setup(() => serveOfflineBuild())

  test('wraps the bundled title in the offline phone social preview', async (ctx) => {
    const page = await reviewOfflineLettering(ctx, 390, 844)
    await page.getByRole('radio', { name: 'Social carousel (ZIP)', exact: true }).check()
    const canvas = page.getByTestId('social-page-front-cover').locator('canvas')
    await page.assertVisible(canvas.and(page.locator('canvas[width]')))
    // flow-allow testing.md: the preview canvas exposes the actual wrapped glyphs only as pixels.
    const data = await canvas.evaluate((node) =>
      (node as unknown as { toDataURL(): string }).toDataURL()
    )
    ctx.assert.isBelow(
      lettering(previewPixels(Buffer.from(data.split(',')[1], 'base64'))).wrapped,
      120
    )
  }).tags(['@font-exports'])

  const print = { format: 'print', width: 1440, height: 900, action: 'Download A4 PDF' }
  const formats = [
    print,
    { format: 'pages', width: 390, height: 844, action: 'Download digital PDF' },
    { format: 'spreads', width: 844, height: 390, action: 'Download digital PDF' },
    { format: 'social', width: 390, height: 844, action: 'Download ZIP (5 PNG)' },
    { format: 'editable', width: 1440, height: 900, action: 'Save editable .fanzine' },
  ]

  test('keeps page 1 text off the facing page in the offline print sheet', async (ctx) => {
    const sample = await downloadOfflineLettering(ctx, print)
    ctx.assert.equal(facingPageInk(sample), 255)
  }).tags(['@font-exports'])

  test('preserves the bundled title accent in the offline {format} download')
    .with(formats)
    .run(async (ctx, row) => {
      const ink = lettering(await downloadOfflineLettering(ctx, row))
      ctx.assert.isAbove(ink.accentHeight, 10)
    })
    .tags(['@font-exports'])

  test('wraps the bundled title in the offline {format} download')
    .with(formats)
    .run(async (ctx, row) => {
      const ink = lettering(await downloadOfflineLettering(ctx, row))
      ctx.assert.isBelow(ink.lastBold, 80)
      ctx.assert.isBelow(ink.wrapped, 80)
    })
    .tags(['@font-exports'])

  test('keeps the regular caption face in the offline {format} download')
    .with(formats)
    .run(async (ctx, row) => {
      const ink = lettering(await downloadOfflineLettering(ctx, row))
      ctx.assert.closeTo(ink.captionInk, 3700, 850)
    })
    .tags(['@font-exports'])

  test('rotates the caption down the right side in the offline {format} download')
    .with(formats)
    .run(async (ctx, row) => {
      const ink = lettering(await downloadOfflineLettering(ctx, row))
      ctx.assert.isBelow(ink.rotated, 200)
    })
    .tags(['@font-exports'])

  test('preserves caption opacity in the offline {format} download')
    .with(formats)
    .run(async (ctx, row) => {
      const ink = lettering(await downloadOfflineLettering(ctx, row))
      ctx.assert.closeTo(ink.captionOpacity, 0.5, 0.1)
    })
    .tags(['@font-exports'])

  test('keeps the clipped glyph visible at the page edge in the offline {format} download')
    .with(formats)
    .run(async (ctx, row) => {
      const ink = lettering(await downloadOfflineLettering(ctx, row))
      ctx.assert.isBelow(ink.clipped, 200)
    })
    .tags(['@font-exports'])

  test('applies a bundled style in {locale} on a {width} px phone')
    .with([
      {
        locale: 'es',
        width: 390,
        height: 844,
        open: 'Se abrió Orbit',
        add: '+ Texto',
        settings: 'Ajustes',
        font: 'Fuente',
        group: 'En este archivo',
      },
      {
        locale: 'fr',
        width: 844,
        height: 390,
        open: 'Orbit ouvert',
        add: '+ Texte',
        settings: 'Réglages',
        font: 'Police',
        group: 'Dans ce fichier',
      },
      {
        locale: 'pt-br',
        width: 390,
        height: 844,
        open: 'Orbit aberto',
        add: '+ Texto',
        settings: 'Ajustes',
        font: 'Fonte',
        group: 'Neste arquivo',
      },
    ] as const)
    .run(async (ctx, row) => {
      await prepareEnglishEditor(ctx)
      await disconnectEditor(ctx)
      const page = await ctx.visit(
        row.locale === 'es'
          ? ctx.route('editor')
          : ctx.route('localized.editor', { locale: row.locale })
      )
      page.setDefaultTimeout(5000)
      await page.setViewportSize({ width: row.width, height: row.height })
      await page.getByTestId('fanzine-file-input').setInputFiles(samplePath)
      await page.assertVisible(page.getByText(row.open, { exact: true }))
      await page.getByRole('status').filter({ hasText: row.open }).getByRole('button').click()
      await page.getByRole('button', { name: row.add, exact: true }).click()
      await page.getByRole('button', { name: row.settings, exact: true }).click()
      await page.getByRole('button', { name: row.font + ': Outfit', exact: true }).click()
      await page
        .getByRole('group', { name: row.group, exact: true })
        .getByRole('option', { name: 'Source Code Pro', exact: true })
        .click()
      await page.assertVisible(
        page.getByRole('button', { name: row.font + ': Source Code Pro Regular', exact: true })
      )
    })

  test('returns to schema 1 when the final bundled style is replaced', async ({
    visit,
    route,
    assert,
  }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    page.setDefaultTimeout(5000)
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.getByTestId('fanzine-file-input').setInputFiles(samplePath)
    await page.assertVisible(page.getByText('Opened Orbit', { exact: true }))
    await page.getByTestId('active-page').click({ position: { x: 180, y: 125 } })
    await page.getByRole('button', { name: 'Font: Space Mono Bold', exact: true }).click()
    await page.getByRole('option', { name: 'Outfit', exact: true }).click()
    const download = await saveFile(page, 5000)
    const entries = await readZipArchive(readFileSync(await download.path()))
    assert.isFalse(entries.some((entry) => entry.name.startsWith('fonts/')))
    const { manifest, document } = inspectFanzineArchive(await download.path())
    assert.equal(manifest.schemaVersion, 1)
    assert.equal(document.schemaVersion, 1)
    assert.notProperty(document, 'fonts')
    assert.include(document.pages[0].elements[0], { text: 'ORBIT', fontFamily: 'Outfit' })
  })

  test('releases document fonts when starting over', async ({ visit, route, assert }) => {
    const page = await visit(route('localized.editor', { locale: 'en' }))
    page.setDefaultTimeout(5000)
    await page.getByTestId('fanzine-file-input').setInputFiles(samplePath)
    await page.assertVisible(page.getByText('Opened Orbit', { exact: true }))
    // flow-allow flow-design-tests: a stale private face is still usable by the browser even when the picker hides it.
    const activeFonts = () =>
      page.evaluate(() => {
        const { document } = globalThis as unknown as {
          document: { fonts: Iterable<{ family: string }> }
        }
        return Array.from(document.fonts).filter((face) => face.family.startsWith('fz-')).length
      })
    assert.equal(await activeFonts(), 3)
    await discardLocalDraft(page)
    await page.assertInputValue(page.getByTestId('editor-title-input'), '')
    assert.equal(await activeFonts(), 0)
    await page.getByRole('button', { name: 'Text', exact: true }).first().click()
    await page.getByRole('button', { name: 'Font: Outfit', exact: true }).click()
    await page.assertNotExists(page.getByRole('group', { name: 'In this file', exact: true }))
  })

  test('keeps the active design when the bundled font has {$self}')
    .with(['a mismatched digest', 'an unreadable glyph map'])
    .run(async ({ visit, route }, problem) => {
      const page = await visit(route('localized.editor', { locale: 'en' }))
      const title = page.getByLabel('Fanzine title', { exact: true })
      await title.fill('Keep this design')
      const entries = await readZipArchive(readFileSync(samplePath))
      const face = entries.find((e) => e.name.endsWith('.ttf'))!
      const json = entries.find((e) => e.name === 'zine.json')!
      const id = face.name.slice(6, -4)
      let wrong = '0'.repeat(64)
      if (problem === 'an unreadable glyph map') {
        // Keep directory, metadata, length and digest valid so the browser must decode the binary.
        const offset = Buffer.from(face.data).indexOf('cmap')
        const view = new DataView(face.data.buffer, face.data.byteOffset, face.data.byteLength)
        const start = view.getUint32(offset + 8)
        face.data.fill(255, start, start + view.getUint32(offset + 12))
        wrong = await sha256Hex(face.data)
      }
      face.name = face.name.replace(id, wrong)
      json.data = new TextEncoder().encode(
        new TextDecoder().decode(json.data).replaceAll(id, wrong)
      )
      await page.getByTestId('fanzine-file-input').setInputFiles({
        name: 'broken.fanzine',
        mimeType: 'application/zip',
        buffer: Buffer.from(createZipArchive(entries)),
      })
      await page.assertVisible(
        page.getByText(
          'A bundled font is missing or could not be loaded. Try opening another copy.',
          { exact: true }
        )
      )
      await page.assertInputValue(title, 'Keep this design')
    })

  test('strips private source fields and confirmations from the editable download', async ({
    visit,
    route,
    assert,
  }) => {
    const entries = await readZipArchive(readFileSync(samplePath))
    const json = entries.find((entry) => entry.name === 'zine.json')!
    const doc = JSON.parse(new TextDecoder().decode(json.data))
    const face = doc.fonts[doc.pages[0].elements[0].fontFamily.slice(3)]
    const expected = { ...face }
    Object.assign(face, {
      url: 'https://private.invalid/font.ttf',
      storageKey: 'example-private-key',
      permissions: { publish: true },
    })
    json.data = new TextEncoder().encode(JSON.stringify(doc))
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await page.getByTestId('fanzine-file-input').setInputFiles({
      name: 'orbit.fanzine',
      mimeType: 'application/zip',
      buffer: Buffer.from(createZipArchive(entries)),
    })
    await page.assertVisible(page.getByText('Opened Orbit', { exact: true }))
    const download = await saveFile(page, 5000)
    const result = inspectFanzineArchive(await download.path())
    assert.propertyVal(result.manifest, 'schemaVersion', 2)
    assert.deepPropertyVal(result.document, 'fonts', {
      [doc.pages[0].elements[0].fontFamily.slice(3)]: expected,
    })
  })

  test('fits the edited text using the bundled monospace advances offline', async (ctx) => {
    await prepareEnglishEditor(ctx)
    await disconnectEditor(ctx)
    const page = await ctx.visit(ctx.route('localized.editor', { locale: 'en' }))
    page.setDefaultTimeout(5000)
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.getByTestId('fanzine-file-input').setInputFiles(samplePath)
    await page.assertVisible(page.getByText('Opened Orbit', { exact: true }))
    await page.getByTestId('active-page').dblclick({ position: { x: 180, y: 125 } })
    // Space Mono advances 0.6 em per glyph. At 64 units only 18 fit on each line.
    // The fallback sans would fit these narrow letters within the initial two lines.
    await page.getByLabel('Edit the zine text', { exact: true }).fill('i'.repeat(42))
    const [download] = await Promise.all([page.waitForEvent('download'), downloadByShortcut(page)])
    const { document } = inspectFanzineArchive(await download.path())
    ctx.assert.include(document.pages[0].elements[0], { height: 232 })
  })

  test('edits and shares the exact bundled face between two offline guests', async (ctx) => {
    const { browser, cleanup, assert, route } = ctx
    const editor = route('localized.editor', { locale: 'en' })
    const fresh = await browser.newContext({
      baseURL: `http://${process.env.HOST}:${process.env.PORT}`,
    })
    cleanup(() => fresh.close())
    await prepareEnglishEditor(ctx)
    const recipient = await fresh.visit(editor)
    await waitForAppServiceWorker(recipient)
    await recipient.getByTestId('editor-file-menu').click()
    await recipient.assertVisible(recipient.getByText('Ready for offline editing', { exact: true }))
    await fresh.setOffline(true)
    await disconnectEditor(ctx)
    const page = await ctx.visit(editor)
    page.setDefaultTimeout(5000)
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.getByTestId('fanzine-file-input').setInputFiles(samplePath)
    await page.assertVisible(page.getByText('Opened Orbit', { exact: true }))
    await page.getByTestId('active-page').dblclick({ position: { x: 180, y: 125 } })
    const text = page.getByLabel('Edit the zine text', { exact: true })
    await page.assertInputValue(text, 'ORBIT')
    await text.fill('Été à São Paulo')
    await text.press('Control+Enter')
    await page.getByRole('button', { name: 'Text', exact: true }).first().click()
    await text.fill('Noël')
    await page.getByRole('button', { name: 'Font: Outfit', exact: true }).press('ArrowDown')
    await page.keyboard.press('Home')
    await page
      .getByRole('option', { name: 'Space Mono', exact: true })
      .and(page.locator(':focus'))
      .press('Enter')
    await page.getByRole('combobox', { name: 'Style', exact: true }).selectOption({ label: 'Bold' })
    await page.assertVisible(
      page.getByRole('button', { name: 'Font: Space Mono Bold', exact: true })
    )

    const [download] = await Promise.all([page.waitForEvent('download'), downloadByShortcut(page)])
    const buffer = readFileSync(await download.path())
    const reopened = await fresh.visit(editor)
    await reopened
      .getByTestId('fanzine-file-input')
      .setInputFiles({ name: download.suggestedFilename(), mimeType: 'application/zip', buffer })
    await reopened.assertVisible(reopened.getByText('Opened Orbit', { exact: true }))
    const id = '405e73d41afb7e5906efce206a326af5c956f38e255f35421c260e861e599c59'
    await reopened.setViewportSize({ width: 1440, height: 900 })
    await reopened.getByTestId('active-page').dblclick({ position: { x: 180, y: 125 } })
    await reopened.assertInputValue(
      reopened.getByLabel('Edit the zine text', { exact: true }),
      'Noël'
    )
    await reopened.assertVisible(
      reopened.getByRole('button', { name: 'Font: Space Mono Bold', exact: true })
    )
    const [second] = await Promise.all([
      reopened.waitForEvent('download'),
      downloadByShortcut(reopened),
    ])
    const entries = await readZipArchive(readFileSync(await second.path()))
    const original = await readZipArchive(readFileSync(samplePath))
    const doc = JSON.parse(
      new TextDecoder().decode(entries.find((e) => e.name === 'zine.json')!.data)
    )
    assert.deepEqual(
      doc.pages[0].elements.map((e: { text: string; fontFamily: string }) => [
        e.text,
        e.fontFamily,
      ]),
      [
        ['Été à São Paulo', 'fz-' + id],
        ['Noël', 'fz-' + id],
      ]
    )
    assert.deepEqual(Object.keys(doc.fonts), [id])
    const sample = JSON.parse(
      new TextDecoder().decode(original.find((e) => e.name === 'zine.json')!.data)
    )
    assert.deepEqual(doc.fonts[id], sample.fonts[id])
    assert.include(doc.fonts[id].notices[0], 'SIL OPEN FONT LICENSE')
    assert.deepEqual(
      entries.filter((e) => e.name.startsWith('fonts/')).map((e) => e.data),
      [original.find((e) => e.name === 'fonts/' + id + '.ttf')!.data]
    )
  })
})

test.group('Bundled files and cloud destinations', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.each.setup(async ({ context }) => {
    await context.browserContext.initiateSession({ domain: process.env.HOST })
  })

  test('keeps {$self} in the tab until a supported cloud action')
    .with(['guest save', 'import', 'replace'])
    .run(async (ctx, action) => {
      const { browserContext, visit, route, assert } = ctx
      if (action === 'replace') {
        const { page, title } = await openSavedDraft(ctx)
        const writes = recordProjectWrites(page)
        await chooseReplacement(page, {
          name: 'orbit.fanzine',
          mimeType: 'application/zip',
          buffer: readFileSync(samplePath),
        })
        await page.assertTextContains(page.getByRole('dialog'), localOnly)
        await page.getByRole('button', { name: 'Keep my zine', exact: true }).click()
        await page.assertInputValue(title, 'Saved draft')
        assert.isEmpty(writes)
        return
      }
      const guest = action === 'guest save'
      if (guest) useFakeGoogleOAuth()
      if (!guest) await browserContext.loginAs(await UserFactory.create())
      const editor = route('localized.editor', { locale: 'en' })
      const page = await visit(editor)
      page.setDefaultTimeout(5000)
      const writes = recordProjectWrites(page)
      if (action === 'import') {
        await importToMyFanzines(page, readFileSync(samplePath))
        await page.assertTextContains(page.getByRole('dialog'), localOnly)
      } else {
        await page.getByTestId('fanzine-file-input').setInputFiles(samplePath)
        await page.assertVisible(page.getByText('Opened Orbit', { exact: true }))
        await saveToCloud(page, guest ? 'Sign in to save to cloud' : 'Save to cloud')
        await page.assertVisible(page.getByText(localOnly, { exact: true }))
        await page.assertInputValue(page.getByTestId('editor-title-input'), 'Orbit')
        if (guest) {
          await page.getByRole('button', { name: 'Save', exact: true }).click()
          await page.assertVisible(
            page.getByRole('menuitem', { name: 'Sign in to save to cloud', exact: true })
          )
        }
      }
      await page.assertPath(editor)
      assert.isEmpty(writes)
    })
})
