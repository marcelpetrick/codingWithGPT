import { urlFor } from '@adonisjs/core/services/url_builder'
import drive from '@adonisjs/drive/services/main'
import limiter from '@adonisjs/limiter/services/main'
import { loseNextCreationResponse } from '#tests/helpers/cloud_editor'
import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import { readFileSync } from 'node:fs'
import { UserFactory } from '#database/factories/user_factory'
import Role from '#models/role'
import { cloudFonts, saveOrbit, samplePath } from '#tests/helpers/cloud_fonts'
import { useFakeDisk } from '#tests/helpers/drive'
import { recordProjectWrites, saveFile, saveToCloud } from '#tests/helpers/save_menu'
import { readZipArchive } from '../../inertia/utils/zip.js'

test.group('Cloud lettering', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.each.setup(async ({ context }) => {
    await context.browserContext.initiateSession({ domain: process.env.HOST })
    return () => limiter.clear(['memory'])
  })

  test('a second device reopens the bundled face after the first cloud save', async (ctx) => {
    const { reopen } = await saveOrbit(ctx)
    const second = await reopen()
    await second.getByTestId('active-page').dblclick({ position: { x: 180, y: 125 } })
    await second.assertVisible(
      second.getByRole('button', { name: 'Font: Space Mono Bold', exact: true })
    )
  })

  test('a manual save carries the revised title to another device', async (ctx) => {
    const { page, reopen } = await saveOrbit(ctx)
    await page.getByTestId('editor-title-input').fill('Orbit II')
    await saveToCloud(page)
    await page.assertText(page.getByTestId('cloud-save-status'), 'Saved')
    const second = await reopen()
    await second.assertInputValue(second.getByTestId('editor-title-input'), 'Orbit II')
  })

  test('autosaved text in a bundled face is editable on another device', async (ctx) => {
    const { page, reopen } = await saveOrbit(ctx)
    await page.getByTestId('active-page').dblclick({ position: { x: 180, y: 125 } })
    const text = page.getByLabel('Edit the zine text', { exact: true })
    await text.fill('Été')
    await text.press('Control+Enter')
    await page.assertText(page.getByTestId('cloud-save-status'), 'Saved')
    const second = await reopen()
    await second.getByTestId('active-page').dblclick({ position: { x: 180, y: 125 } })
    await second.assertInputValue(second.getByLabel('Edit the zine text', { exact: true }), 'Été')
  })

  test('an edited download on another device includes only the used face and notices', async (ctx) => {
    const { assert } = ctx
    const { reopen } = await saveOrbit(ctx)
    const second = await reopen()
    await second.getByTestId('active-page').dblclick({ position: { x: 180, y: 125 } })
    const edited = second.getByLabel('Edit the zine text', { exact: true })
    await edited.fill('Noël')
    await edited.press('Control+Enter')
    const download = await saveFile(second)
    const entries = await readZipArchive(readFileSync(await download.path()))
    const original = await readZipArchive(readFileSync(samplePath))
    const doc = JSON.parse(
      new TextDecoder().decode(entries.find((e) => e.name === 'zine.json')!.data)
    )
    const sample = JSON.parse(
      new TextDecoder().decode(original.find((e) => e.name === 'zine.json')!.data)
    )
    const id = sample.pages[0].elements[0].fontFamily.slice(3)
    assert.equal(doc.pages[0].elements[0].text, 'Noël')
    assert.deepEqual(doc.fonts, { [id]: sample.fonts[id] })
    assert.deepEqual(
      entries.filter((e) => e.name.startsWith('fonts/')).map((e) => e.data),
      [original.find((e) => e.name === sample.fonts[id].path)!.data]
    )
    assert.notMatch(JSON.stringify(doc), /\/zines\/|storageKey|my-fonts/)
  })

  test('the admin reader waits for the private draft face and retries a failed load', async ({
    browserContext,
    visit,
    route,
  }) => {
    useFakeDisk()
    const owner = await cloudFonts()
    const id = await owner.create()
    const admin = await UserFactory.create()
    await admin.assignRole(await Role.ensureAdmin())
    await browserContext.loginAs(admin)
    const page = await visit(route('admin_zines.index'))
    page.setDefaultTimeout(5000)
    const path = route('admin_zine_fonts.show', { zine_id: id, sha256: owner.digest })
    await page.route(path, (req) => req.abort(), { times: 1 })
    await page.getByRole('link', { name: 'Ver Test Zine', exact: true }).click()
    await page.assertVisible(page.getByRole('alert'))
    await page.assertNotExists(page.getByTestId('reader-page-front-cover'))
    await page.getByRole('button', { name: 'Reintentar', exact: true }).click()
    await page.assertVisible(page.getByTestId('reader-page-front-cover').locator('canvas[width]'))
  })

  test('recovers from a font upload failure in {locale} on a {width}px screen')
    .with([
      {
        locale: 'en',
        opened: 'Opened Orbit',
        width: 1440,
        height: 900,
        save: 'Save',
        cloud: 'Save to cloud',
        retry: 'Retry cloud save',
        error: 'Couldn’t save a font. Retry or download a .fanzine file to keep your edits.',
      },
      {
        locale: 'es',
        opened: 'Se abrió Orbit',
        width: 390,
        height: 844,
        save: 'Guardar',
        cloud: 'Guardar en la nube',
        retry: 'Reintentar en la nube',
        error:
          'No se pudo guardar una fuente. Vuelve a intentarlo o descarga un archivo .fanzine para conservar tus cambios.',
      },
      {
        locale: 'fr',
        opened: 'Orbit ouvert',
        width: 844,
        height: 390,
        save: 'Enregistrer',
        cloud: 'Enregistrer dans le cloud',
        retry: 'Réessayer dans le cloud',
        error:
          'Impossible d’enregistrer une police. Réessayez ou téléchargez un fichier .fanzine pour conserver vos modifications.',
      },
      {
        locale: 'pt-br',
        opened: 'Orbit aberto',
        width: 390,
        height: 844,
        save: 'Salvar',
        cloud: 'Salvar na nuvem',
        retry: 'Tentar de novo na nuvem',
        error:
          'Não foi possível salvar uma fonte. Tente novamente ou baixe um arquivo .fanzine para manter suas alterações.',
      },
    ] as const)
    .run(async ({ browserContext, visit, route }, row) => {
      useFakeDisk()
      await browserContext.loginAs(await UserFactory.create())
      const page = await visit(
        row.locale === 'es' ? route('editor') : route('localized.editor', { locale: row.locale })
      )
      page.setDefaultTimeout(6000)
      await page.setViewportSize({ width: row.width, height: row.height })
      await page.route('**/zine-font-uploads', (req) => req.abort(), { times: 1 })
      await page.getByTestId('fanzine-file-input').setInputFiles(samplePath)
      await page.assertVisible(page.getByText(row.opened, { exact: true }))
      await page.getByRole('button', { name: row.save, exact: true }).click()
      await page.getByRole('menuitem', { name: row.cloud, exact: true }).click()
      await page.assertVisible(page.getByText(row.error, { exact: true }))
      await page.getByRole('button', { name: row.retry, exact: true }).click()
      await page.waitForURL(/\/zines\/\d+\/edit$/)
    })

  test('an interrupted first save releases its staged fonts before retry', async ({
    browserContext,
    visit,
    route,
    assert,
  }) => {
    useFakeDisk()
    await browserContext.loginAs(await UserFactory.create())
    await browserContext.addInitScript('delete AbortSignal.timeout')
    const page = await visit(route('localized.editor', { locale: 'en' }))
    page.setDefaultTimeout(6000)
    await page.getByTestId('fanzine-file-input').setInputFiles(samplePath)
    await page.assertVisible(page.getByText('Opened Orbit', { exact: true }))
    await page.route(urlFor.post('zines.store').url, (req) => req.abort(), { times: 1 })
    const uploaded = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === urlFor.post('zine_font_uploads.store').url &&
        response.ok()
    )
    await saveToCloud(page)
    await uploaded
    await page.assertVisible(page.getByRole('button', { name: 'Retry cloud save', exact: true }))
    const files = await drive.use().listAll('fonts', { recursive: true })
    assert.isEmpty([...files.objects])
  })

  test('a new tab recovers the first save’s staging space after cleanup lost its connection', async ({
    browserContext,
    visit,
    route,
    assert,
  }) => {
    useFakeDisk()
    await browserContext.loginAs(await UserFactory.create())
    const editor = route('localized.editor', { locale: 'en' })
    const page = await visit(editor)
    await page.getByTestId('fanzine-file-input').setInputFiles(samplePath)
    await page.assertVisible(page.getByText('Opened Orbit', { exact: true }))
    await page.route(urlFor.post('zines.store').url, (req) => req.abort(), { times: 1 })
    await page.route('**/zine-font-uploads/*', (req) => req.abort(), { times: 1 })
    await saveToCloud(page)
    await page.assertVisible(page.getByRole('button', { name: 'Retry cloud save', exact: true }))
    await page.close()

    const next = await visit(editor)
    await next.getByTestId('fanzine-file-input').setInputFiles(samplePath)
    await next.assertVisible(next.getByText('Opened Orbit', { exact: true }))
    await saveToCloud(next)
    await next.waitForURL(/\/zines\/\d+\/edit$/)
    const files = await drive.use().listAll('fonts', { recursive: true })
    assert.lengthOf([...files.objects], 1)
  })

  test('a failed private font read blocks substitute editing until retry', async ({
    browserContext,
    visit,
    route,
  }) => {
    useFakeDisk()
    await browserContext.loginAs(await UserFactory.create())
    const page = await visit(route('localized.editor', { locale: 'en' }))
    page.setDefaultTimeout(7500)
    await page.setViewportSize({ width: 390, height: 844 })
    await page.getByTestId('fanzine-file-input').setInputFiles(samplePath)
    await page.assertVisible(page.getByText('Opened Orbit', { exact: true }))
    await saveToCloud(page)
    await page.waitForURL(/\/zines\/\d+\/edit$/)
    await page.route('**/zines/*/fonts/*', (req) => req.fulfill({ status: 200, body: 'damaged' }), {
      times: 1,
    })
    await page.reload()
    await page.assertVisible(
      page.getByText(
        'A font couldn’t load. Retry to open this fanzine with the correct lettering.',
        { exact: true }
      )
    )
    await page.assertNotExists(page.getByTestId('active-page'))
    await page.getByRole('button', { name: 'Retry', exact: true }).click()
    await page.assertVisible(page.getByTestId('active-page'))
  })

  test('opening, editing and downloading a device file sends no fonts to the account', async ({
    browserContext,
    visit,
    route,
    assert,
  }) => {
    useFakeDisk()
    await browserContext.loginAs(await UserFactory.create())
    const page = await visit(route('localized.editor', { locale: 'en' }))
    const writes = recordProjectWrites(page)
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.getByTestId('fanzine-file-input').setInputFiles(samplePath)
    await page.assertVisible(page.getByText('Opened Orbit', { exact: true }))
    await page.getByTestId('editor-title-input').fill('Stay here')
    const backup = await saveFile(page)
    await backup.path()
    await page.assertVisible(page.getByTestId('local-save-status'))
    assert.isEmpty(writes)
  })

  test('a lost creation response reattaches the same font version without a second write', async ({
    browserContext,
    visit,
    route,
    assert,
  }) => {
    useFakeDisk()
    await browserContext.loginAs(await UserFactory.create())
    const page = await visit(route('localized.editor', { locale: 'en' }))
    page.setDefaultTimeout(7500)
    await page.getByTestId('fanzine-file-input').setInputFiles(samplePath)
    await page.assertVisible(page.getByText('Opened Orbit', { exact: true }))
    await loseNextCreationResponse(page)
    const writes = recordProjectWrites(page)
    await saveToCloud(page)
    await page.getByRole('button', { name: 'Retry cloud save', exact: true }).click()
    await page.waitForURL(/\/zines\/\d+\/edit$/)
    await page.assertText(page.getByTestId('cloud-save-status'), 'Saved')
    assert.deepEqual(writes, [
      urlFor.post('zine_font_uploads.store').url,
      urlFor.post('zines.store').url,
    ])
  })
})
