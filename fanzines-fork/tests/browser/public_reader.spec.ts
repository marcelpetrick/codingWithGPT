import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import { setupPublishedZine } from '#tests/helpers/zine_fixtures'

test.group('Public reader', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('turns one page at a time on a phone viewport', async ({ visit, route }) => {
    const { publication } = await setupPublishedZine()
    const page = await visit(route('published_zines.show', { publicId: publication.publicId }))
    await page.setViewportSize({ width: 390, height: 844 })
    await page.assertVisible(page.getByText('1 / 8', { exact: true }))
    await page.assertVisible(page.getByTestId('reader-page-front-cover'))
    await page.getByRole('button', { name: 'Next page', exact: true }).click()
    await page.assertVisible(page.getByTestId('reader-page-p1'))
    await page.assertNotExists(page.getByTestId('reader-page-p2'))
    await page.assertVisible(page.getByRole('group', { name: 'Page 2 of 8', exact: true }))
    await page.assertVisible(page.getByText('2 / 8', { exact: true }))
    await page.getByRole('button', { name: 'Previous page', exact: true }).click()
    await page.assertVisible(page.getByTestId('reader-page-front-cover'))
  })

  test('preserves the selected page across desktop spreads and phone views', async ({
    visit,
    route,
  }) => {
    const { publication } = await setupPublishedZine()
    const page = await visit(route('published_zines.show', { publicId: publication.publicId }))
    await page.setViewportSize({ width: 390, height: 844 })
    await page.assertVisible(page.getByText('1 / 8', { exact: true }))
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('ArrowRight')
    await page.assertVisible(page.getByTestId('reader-page-p2'))
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.assertVisible(page.getByRole('button', { name: 'Next spread', exact: true }))
    await page.assertVisible(page.getByTestId('reader-page-p1'))
    await page.assertVisible(page.getByTestId('reader-page-p2'))
    await page.setViewportSize({ width: 320, height: 568 })
    await page.assertVisible(page.getByText('3 / 8', { exact: true }))
    await page.assertVisible(page.getByTestId('reader-page-p2'))
    await page.assertNotExists(page.getByTestId('reader-page-p1'))
  })

  test('stops at the minimum and maximum zoom levels', async ({ visit, route }) => {
    const { publication } = await setupPublishedZine()
    const page = await visit(route('published_zines.show', { publicId: publication.publicId }))
    await page.setViewportSize({ width: 390, height: 844 })
    const zoomIn = page.getByRole('button', { name: 'Zoom in', exact: true })
    const zoomOut = page.getByRole('button', { name: 'Zoom out', exact: true })
    const reset = page.getByRole('button', { name: 'Reset zoom', exact: true })
    await page.assertDisabled(zoomOut)
    await page.assertDisabled(reset)
    await zoomIn.click({ clickCount: 4 })
    await page.assertTextContains(reset, '300%')
    await page.assertDisabled(zoomIn)
    await zoomOut.click()
    await page.assertTextContains(reset, '250%')
  })

  test('double tap toggles between fitted and enlarged views', async ({ visit, route }) => {
    const { publication } = await setupPublishedZine()
    const page = await visit(route('published_zines.show', { publicId: publication.publicId }))
    await page.setViewportSize({ width: 390, height: 844 })
    const reset = page.getByRole('button', { name: 'Reset zoom', exact: true })
    await page.assertVisible(reset)
    const cover = page.getByTestId('reader-page-front-cover')
    await cover.dblclick()
    await page.assertTextContains(reset, '200%')
    await cover.dblclick()
    await page.assertTextContains(reset, '100%')
  })

  test('turning a zoomed page restores the fit', async ({ visit, route }) => {
    const { publication } = await setupPublishedZine()
    const page = await visit(route('published_zines.show', { publicId: publication.publicId }))
    await page.setViewportSize({ width: 390, height: 844 })
    await page.getByRole('button', { name: 'Zoom in', exact: true }).click()
    await page.getByRole('button', { name: 'Next page', exact: true }).click()
    await page.assertTextContains(
      page.getByRole('button', { name: 'Reset zoom', exact: true }),
      '100%'
    )
  })

  test('pans by drag without changing the zoomed page', async ({ visit, route, assert }) => {
    const { publication } = await setupPublishedZine()
    const page = await visit(route('published_zines.show', { publicId: publication.publicId }))
    await page.setViewportSize({ width: 390, height: 844 })
    const cover = page.getByTestId('reader-page-front-cover')
    await page.getByRole('button', { name: 'Zoom in', exact: true }).click()

    const canReachEdge = () =>
      cover.evaluate((element) => {
        const rect = element.getBoundingClientRect()
        return element.contains(
          element.ownerDocument.elementFromPoint(rect.right - 1, rect.top + rect.height / 2)
        )
      })
    assert.isFalse(await canReachEdge())

    await cover.dragTo(cover, {
      sourcePosition: { x: 265, y: 200 },
      targetPosition: { x: 140, y: 200 },
    })
    await page.assertVisible(page.getByText('1 / 8', { exact: true }))
    assert.isTrue(await canReachEdge())
  })

  test('can hide controls, keep reading and restore the actions', async ({ visit, route }) => {
    const { publication } = await setupPublishedZine()
    const page = await visit(route('published_zines.show', { publicId: publication.publicId }))
    await page.setViewportSize({ width: 320, height: 568 })
    const menu = page.getByRole('button', { name: 'Print & more', exact: true })
    await page.getByRole('button', { name: 'Hide controls', exact: true }).click()
    await page.assertNotVisible(menu)
    await page.keyboard.press('ArrowRight')
    await page.assertVisible(page.getByTestId('reader-page-p1'))
    await page.getByRole('button', { name: 'Show controls', exact: true }).click()
    await page.assertVisible(menu)
  })

  test('shows permitted phone actions for {role}')
    .with([
      { role: 'guest when downloads allowed', allow: true, owner: false },
      { role: 'guest when downloads disabled', allow: false, owner: false },
      { role: 'owner when downloads disabled', allow: false, owner: true },
    ])
    .run(async ({ visit, route, browserContext, assert }, { allow, owner }) => {
      const { author, publication } = await setupPublishedZine({
        locale: 'en',
        allowDownloadFanzine: allow,
      })
      if (owner) {
        // WebKit rejects the default test cookie domain because it includes the server port.
        await browserContext.initiateSession({ domain: process.env.HOST })
        await browserContext.loginAs(author)
      }
      const page = await visit(route('published_zines.show', { publicId: publication.publicId }))
      await page.setViewportSize({ width: 320, height: 568 })
      const report = page.getByRole('link', { name: 'Report', exact: true })
      await page.assertVisible(report)
      assert.include((await report.getAttribute('href')) ?? '', publication.publicId)
      await page.getByRole('button', { name: 'Print & more', exact: true }).click()
      await page.assertVisible(page.getByRole('button', { name: 'How to fold', exact: true }))
      const editLink = page.getByRole('link', { name: 'Edit', exact: true })
      if (owner) await page.assertVisible(editLink)
      else await page.assertNotExists(editLink)
      if (!allow) {
        await page.assertNotExists(page.getByTestId('reader-download-fanzine-btn'))
        await page.assertNotExists(page.getByTestId('reader-remix-btn'))
        return
      }
      await page.assertVisible(page.getByRole('button', { name: 'Download .fanzine', exact: true }))
      await page.assertVisible(page.getByRole('button', { name: 'Remix', exact: true }))
    })
})
