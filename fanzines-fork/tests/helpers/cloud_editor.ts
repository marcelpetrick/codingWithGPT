import app from '@adonisjs/core/services/app'
import { FREE_MAX_ASSET_BYTES_PER_USER } from '#values/zine_limits'
import { seedAssetsSummingToBytes } from '#tests/helpers/entitlement_fixtures'
import type { Page } from 'playwright'
import { getActiveTest } from '@japa/runner'
import { createMinimalFanzineArchiveBytes } from '#tests/helpers/fanzine_inspect'
import type { TestContext } from '@japa/runner/core'
import { UserFactory } from '#database/factories/user_factory'
import { createDraftZineForUser } from '#tests/helpers/zine_fixtures'

export async function openPhotoAtCapacity({ browserContext, visit, route }: TestContext) {
  const user = await UserFactory.create()
  await seedAssetsSummingToBytes(user, FREE_MAX_ASSET_BYTES_PER_USER)
  await browserContext.loginAs(user)
  const page = await visit(route('localized.editor', { locale: 'en' }))
  await page.setViewportSize({ width: 1280, height: 800 })
  await page
    .getByTestId('image-file-input')
    .setInputFiles(app.makePath('tests/fixtures/blue-600x300.png'))
  await page.assertVisible(page.getByText('1 of 8 pages', { exact: true }))
  return page
}

export async function openSavedDraft({ browserContext, visit, route }: TestContext) {
  const author = await UserFactory.create()
  const draft = await createDraftZineForUser(author, 'Saved draft')
  await browserContext.loginAs(author)
  const page = await visit(route('localized.zines.index', { locale: 'en' }))
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.getByRole('heading', { name: draft.title, exact: true }).getByRole('link').click()
  const status = page.getByTestId('cloud-save-status')
  await page.assertText(status, 'Saved')
  return {
    page,
    id: draft.id,
    status,
    title: page.getByTestId('editor-title-input'),
    editorPath: route('localized.zines.edit', { locale: 'en', id: draft.id }),
  }
}

export async function openFailedDraft(ctx: TestContext) {
  const editor = await openSavedDraft(ctx)
  const { page, title, status } = editor
  await page.route('**/zines/*', (request) => request.abort('connectionfailed'), { times: 1 })
  await title.fill('Keep this title')
  await title.press('Control+s')
  await page.assertText(status, 'Save failed')
  return editor
}

// WebKit can lose multipart bytes when Playwright replays a request. Let the
// browser send the real save and control only when its response reaches the editor.
async function interceptSaveResponse(
  page: Page,
  method: 'POST' | 'PATCH',
  action: 'delay' | 'drop',
  afterCommit?: () => Promise<void>
) {
  const test = getActiveTest()!
  const statuses: number[] = []
  test.cleanup(() =>
    test.context.assert.deepEqual(statuses, [200], 'The server must accept the save')
  )
  await page.exposeFunction('afterZineSave', (code: number) => {
    statuses.push(code)
    return afterCommit?.()
  })
  await page.evaluate(
    (options) => {
      const browser = globalThis as typeof globalThis & {
        afterZineSave(status: number): Promise<void>
      }
      const send = browser.fetch
      browser.fetch = async (...args) => {
        const response = await send(...args)
        if (args[1]?.method !== options.method) return response
        const path = new URL(response.url).pathname
        const matches = options.method === 'POST' ? path === '/zines' : /^\/zines\/\d+$/.test(path)
        if (!matches) return response
        browser.fetch = send
        await browser.afterZineSave(response.status)
        if (options.action === 'drop') throw new TypeError('Connection lost')
        return response
      }
    },
    { method, action }
  )
}

export function loseNextCreationResponse(page: Page) {
  return interceptSaveResponse(page, 'POST', 'drop')
}

export function delayCreationResponse(page: Page, afterCommit: () => Promise<void>) {
  return interceptSaveResponse(page, 'POST', 'delay', afterCommit)
}

export function dropCommittedUpdateResponse(page: Page, afterCommit?: () => Promise<void>) {
  return interceptSaveResponse(page, 'PATCH', 'drop', afterCommit)
}

export async function importToMyFanzines(
  page: Page,
  buffer = Buffer.from(
    createMinimalFanzineArchiveBytes({ title: 'Sunday', coverText: 'A new edition' })
  )
) {
  await page.getByTestId('editor-file-menu').click()
  const [picker] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByRole('menuitem', { name: 'Import to My fanzines', exact: true }).click(),
  ])
  await picker.setFiles({ name: 'sunday.fanzine', mimeType: 'application/zip', buffer })
}

export async function openFileOverBrowserDraft(page: Page) {
  const title = page.getByLabel('Fanzine title', { exact: true })
  await title.fill('First project')
  await page.assertText(page.getByTestId('local-save-status'), 'Only in this tab')
  await page.getByTestId('fanzine-file-input').setInputFiles({
    name: 'other.fanzine',
    mimeType: 'application/vnd.fanzines+zip',
    buffer: Buffer.from(
      createMinimalFanzineArchiveBytes({ title: 'From file', coverText: 'Other pages' })
    ),
  })
  await page.getByRole('button', { name: 'Discard changes and open', exact: true }).click()
  await page.assertInputValue(title, 'From file')
}

export async function chooseReplacement(
  page: Page,
  file = {
    name: 'weekend.fanzine',
    mimeType: 'application/vnd.fanzines+zip',
    buffer: Buffer.from(
      createMinimalFanzineArchiveBytes({ title: 'From file', coverText: 'Weekend pages' })
    ),
  },
  action = 'Replace from file'
) {
  await page.getByTestId('editor-file-menu').click()
  const [picker] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByRole('menuitem', { name: action, exact: true }).click(),
  ])
  await picker.setFiles(file)
}
