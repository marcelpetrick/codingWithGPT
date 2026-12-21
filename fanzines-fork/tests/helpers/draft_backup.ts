import type { Page } from 'playwright'
import type { TestContext } from '@japa/runner/core'

export async function openPhotoBackup({ browserContext, visit, route }: TestContext) {
  // Let Playwright interrupt the archive's asset fetch before the offline cache serves it.
  await browserContext.route('**/sw.js*', (request) => request.abort())
  const page = await visit(`${route('localized.editor', { locale: 'en' })}?template=photo-zine`)
  await page.assertVisible(page.getByText('8 of 8 pages', { exact: true }))
  await page.assertText(page.getByTestId('local-save-status'), 'Only in this tab')
  await page.getByTestId('editor-file-menu').click()
  await page.getByRole('menuitem', { name: 'New fanzine', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'New fanzine', exact: true })
  return {
    page,
    dialog,
    backup: dialog.getByRole('button', { name: 'Download .fanzine backup', exact: true }),
    photo: '**/images/templates/photo-sunlit.webp',
  }
}

export async function discardLocalDraft(page: Page) {
  await page.getByTestId('editor-file-menu').click()
  await page.getByRole('menuitem', { name: 'New fanzine', exact: true }).click()
  await page.getByRole('button', { name: 'Discard and start over', exact: true }).click()
}
