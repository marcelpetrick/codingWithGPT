import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import { captureCreatorSurveys } from '#tests/helpers/creator_surveys'

test.group('Creator surveys', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.each.setup(({ context }) =>
    context.browserContext.initiateSession({ domain: process.env.HOST })
  )

  test('sends only an explicit answer after three quiet minutes', async ({
    visit,
    browserContext,
    route,
    assert,
  }) => {
    const question = 'Quelque chose t’empêche de commencer ?'
    const { events, received, loaded } = await captureCreatorSurveys(browserContext)
    const page = await visit(route('localized.editor', { locale: 'fr' }))
    await loaded
    await received('zine_editor_opened')
    await page.clock.fastForward(170_000)
    await page.assertNotExists(page.getByText(question, { exact: true }))
    await page.clock.fastForward(11_000)
    await page.getByText(question, { exact: true }).click()
    await page.getByRole('textbox', { name: question, exact: true }).fill('  Need help  ')
    await received('survey shown')
    assert.notInclude(JSON.stringify(events), 'Need help')
    await page.getByRole('button', { name: 'Envoyer', exact: true }).click()
    const sent = await received('survey sent')
    assert.include(sent, {
      'locale': 'fr',
      '$survey_completed': true,
      '$survey_response_test-question': 'Need help',
    })
    assert.isString(sent.$survey_submission_id)
    await page.assertNotExists(page.getByText(question, { exact: true }))
    assert.isFalse(events.some((item) => item.event === 'survey dismissed'))
    assert.isEmpty(
      await page.evaluate(() => Object.keys(localStorage).filter((key) => /survey/i.test(key)))
    )
  })

  test('asks after a nonblank export and respects dismissal on later exports', async ({
    visit,
    browserContext,
    route,
    assert,
  }) => {
    const { events, received, loaded } = await captureCreatorSurveys(browserContext, {
      sample: true,
    })
    const page = await visit(route('localized.editor', { locale: 'en' }))
    await loaded
    await page.getByRole('button', { name: 'Text', exact: true }).click()
    await page.getByLabel('Edit the zine text', { exact: true }).fill('Secret cover')
    await page.getByRole('button', { name: 'Review', exact: true }).click()
    const download = page.getByRole('button', { name: 'Download A4 PDF', exact: true })
    await download.click()
    await received('zine_pdf_export_succeeded')
    const ready = page.getByRole('dialog', { name: 'Your zine is ready', exact: true })
    await page.assertVisible(ready)
    const prompt = page.getByRole('complementary', { name: /How easy/ })
    await page.clock.fastForward(60_000)
    await page.assertNotExists(prompt)
    await page.keyboard.press('Escape')
    await page.assertNotExists(ready)
    await page.clock.fastForward(3000)
    await page.assertVisible(prompt)
    await prompt.getByRole('button', { name: 'Close', exact: true }).click()
    await received('survey dismissed')
    await download.click()
    await page.assertVisible(ready)
    await page.keyboard.press('Escape')
    await page.assertNotExists(ready)
    await page.clock.fastForward(60_000)
    await page.assertNotExists(prompt)
    assert.lengthOf(
      events.filter((e) => e.event === 'survey shown'),
      1
    )
    assert.notInclude(JSON.stringify(events), 'Secret cover')
    assert.isEmpty(
      await page.evaluate(() => Object.keys(localStorage).filter((key) => /survey/i.test(key)))
    )
  })
})
