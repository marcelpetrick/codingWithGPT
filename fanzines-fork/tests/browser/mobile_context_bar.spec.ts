import { test } from '@japa/runner'

test.group('Mobile context bar', () => {
  test('edits a tapped text box at the caret and undoes the change in one step', async ({
    browser,
    cleanup,
    route,
  }) => {
    const phone = await browser.newContext({
      baseURL: `http://${process.env.HOST}:${process.env.PORT}`,
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: browser.browserType().name() !== 'firefox',
    })
    cleanup(() => phone.close())
    const page = await phone.visit(route('localized.editor', { locale: 'en' }))
    const canvas = page.getByTestId('active-page')
    const text = page.getByLabel('Edit the zine text', { exact: true })
    const done = page.getByRole('button', { name: 'Done', exact: true })
    const cover = { position: { x: 130, y: 92 } }

    await page.getByRole('button', { name: '+ Text', exact: true }).tap()
    await text.fill('Cover')
    await done.tap()
    await canvas.tap({ position: { x: 40, y: 260 } })
    await page.assertVisible(page.getByRole('button', { name: '+ Text', exact: true }))
    await canvas.tap(cover)
    await page.getByRole('button', { name: 'Edit', exact: true }).tap()
    await page.keyboard.type(' story')
    await page.assertInputValue(text, 'Cover story')
    await done.tap()
    await page.assertNotVisible(text)
    await page.getByRole('button', { name: 'Edit', exact: true }).tap()
    await page.assertInputValue(text, 'Cover story')
    await text.press('Escape')

    await page.getByRole('button', { name: 'Undo', exact: true }).tap()
    await canvas.tap(cover)
    await canvas.tap(cover)
    await page.assertInputValue(text, 'Cover')
  })

  test('keeps canceled text out of undo history after {action} on Done')
    .with([{ action: 'keyboard focus' }, { action: 'an aborted press' }])
    .run(async ({ visit, route, browser }, { action }) => {
      const page = await visit(route('localized.editor', { locale: 'en' }))
      await page.setViewportSize({ width: 390, height: 844 })
      const text = page.getByLabel('Edit the zine text', { exact: true })
      const done = page.getByRole('button', { name: 'Done', exact: true })
      await page.getByRole('button', { name: '+ Text', exact: true }).click()
      await text.fill('Cover')
      await done.click()
      await page.getByRole('button', { name: 'Edit', exact: true }).click()
      await text.fill('Discard me')

      if (action === 'keyboard focus') {
        // Option-Tab includes buttons in sequential navigation on macOS WebKit.
        const macWebKit = process.platform === 'darwin' && browser.browserType().name() === 'webkit'
        await text.press(macWebKit ? 'Alt+Tab' : 'Tab')
        await page.assertVisible(done.and(page.locator(':focus')))
      } else {
        await done.hover()
        await page.mouse.down()
        await page.mouse.move(0, 0)
        await page.mouse.up()
      }

      await page.keyboard.press('Escape')
      await page.getByRole('button', { name: 'Undo', exact: true }).click()
      await page.getByTestId('active-page').dblclick({ position: { x: 130, y: 92 } })
      await page.assertInputValue(text, 'Type here')
    })
})
