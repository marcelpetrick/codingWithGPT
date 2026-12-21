import type { Page } from 'playwright'

export async function saveToCloud(
  page: Page,
  action: 'Save to cloud' | 'Sign in to save to cloud' = 'Save to cloud'
) {
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await page.getByRole('menuitem', { name: action, exact: true }).click()
}

export async function downloadByShortcut(page: Page) {
  await page.keyboard.press('Control+s')
  await page.getByRole('menuitem', { name: 'Download .fanzine', exact: true }).click()
}

export function recordProjectWrites(page: Page) {
  const writes: string[] = []
  page.on('request', (request) => {
    if (!['POST', 'PATCH'].includes(request.method())) return
    const { pathname } = new URL(request.url())
    if (!/^\/(zines(?:\/\d+)?|zine-assets|zine-font-uploads|my-fonts)$/.test(pathname)) return
    writes.push(pathname)
  })
  return writes
}

export async function saveFile(page: Page, timeout?: number) {
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout }),
    page.getByRole('menuitem', { name: 'Download .fanzine', exact: true }).click(),
  ])
  return download
}
