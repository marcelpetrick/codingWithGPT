import type { Page } from 'playwright'
import app from '@adonisjs/core/services/app'

export async function addPhoto(page: Page, button: 'Choose photos' | '+ Photo' = 'Choose photos') {
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByRole('button', { name: button, exact: true }).click(),
  ])
  await chooser.setFiles(app.makePath('tests/fixtures/blue-600x300.png'))
}
