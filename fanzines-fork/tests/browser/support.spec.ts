import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import limiter from '@adonisjs/limiter/services/main'
import posthogConfig from '#config/posthog'
import { UserFactory } from '#database/factories/user_factory'
import { openFailedDraft } from '#tests/helpers/cloud_editor'
import { openFailedBlankDownload } from '#tests/helpers/export_failures'
import { useFakeGoogleOAuth } from '#tests/helpers/fake_google_oauth'
import { interceptPosthogSupport } from '#tests/helpers/posthog_support'

test.group('Support page', (group) => {
  group.each.setup(() => testUtils.db().truncate())
  group.each.setup(async ({ context }) => {
    await context.browserContext.initiateSession({ domain: process.env.HOST })
    await context.browserContext.route('**/sw.js*', (request) => request.abort())
  })
  group.each.setup(() => () => limiter.clear(['memory']))

  test('renders localized FAQs and direct email fallback in {locale}')
    .with([
      {
        locale: 'es',
        isDefault: true,
        heading: 'Ayuda y soporte.',
        faqQuestion: '¿Por qué no encajan las páginas al imprimir y doblar?',
        submitLabel: 'Enviar mensaje',
      },
      {
        locale: 'en',
        isDefault: false,
        heading: 'Help & support.',
        faqQuestion: 'Why don’t the pages line up when I print and fold?',
        submitLabel: 'Send message',
      },
      {
        locale: 'fr',
        isDefault: false,
        heading: 'Aide et support.',
        faqQuestion: 'Pourquoi les pages ne s’alignent-elles pas après impression et pliage ?',
        submitLabel: 'Envoyer le message',
      },
      {
        locale: 'pt-br',
        isDefault: false,
        heading: 'Ajuda e suporte.',
        faqQuestion: 'Por que as páginas não alinham ao imprimir e dobrar?',
        submitLabel: 'Enviar mensagem',
      },
    ])
    .run(async ({ visit, route }, { locale, isDefault, heading, faqQuestion, submitLabel }) => {
      interceptPosthogSupport()
      const target = isDefault
        ? route('support_messages.create')
        : route('localized.support_messages.create', { locale })

      const page = await visit(target)

      await page.assertVisible(page.getByRole('heading', { level: 1, name: heading, exact: true }))
      await page.assertVisible(page.getByText(faqQuestion, { exact: true }))
      await page.assertVisible(page.getByRole('button', { name: submitLabel, exact: true }))
      await page.assertVisible(
        page.getByRole('link', { name: 'info@fanzines.app', exact: true }).first()
      )
    })

  test('preselects the topic from query parameters and preserves safe params across language switches', async ({
    visit,
    route,
    assert,
  }) => {
    interceptPosthogSupport()

    const page = await visit(
      `${route('localized.support_messages.create', { locale: 'en' })}?topic=export&from=editor&secret=dropme`
    )

    const topicSelect = page.getByLabel(/Topic/)
    assert.equal(await topicSelect.inputValue(), 'export')

    await page
      .getByRole('banner')
      .getByRole('button', { name: 'Language: English', exact: true })
      .click()
    await page.getByRole('menuitem', { name: 'Français', exact: true }).click()

    await page.assertPath(route('localized.support_messages.create', { locale: 'fr' }))
    assert.equal(new URL(page.url()).search, '?topic=export&from=editor')
    assert.equal(await page.getByLabel(/Sujet/).inputValue(), 'export')
  })

  test('shows validation on the support form after cancelling Google sign-in', async ({
    visit,
    route,
  }) => {
    useFakeGoogleOAuth({ accessDenied: true })
    interceptPosthogSupport()
    const login = await visit(route('localized.sessions.create', { locale: 'en' }))
    await login.getByRole('button', { name: 'Continue with Google', exact: true }).click()
    await login.assertVisible(login.getByText('You cancelled the Google sign-in.', { exact: true }))

    const support = route('localized.support_messages.create', { locale: 'en' })
    const page = await visit(support + '?topic=bug')
    await page.getByLabel(/Your email/).fill('reader@example.test')
    // Meets the browser's minimum length, but becomes too short when trimmed.
    await page.getByLabel(/Message/).fill('    help    ')
    await page.getByRole('button', { name: 'Send message', exact: true }).click()
    await page.assertVisible(page.getByRole('alert').filter({ hasText: /10/ }))
    await page.assertPath(support)
  })

  test('submits a guest support message to PostHog Support and shows email reply confirmation', async ({
    visit,
    route,
    assert,
  }) => {
    const captured = interceptPosthogSupport()

    const page = await visit(
      `${route('localized.support_messages.create', { locale: 'en' })}?topic=bug&from=footer`
    )
    await page.getByLabel(/Your email/).fill('reader@example.com')
    await page.getByLabel(/Your name/).fill('Alex Maker')
    await page
      .getByLabel(/Message/)
      .fill('Fold marks look slightly shifted when exporting from Safari.')
    await page.getByRole('button', { name: 'Send message', exact: true }).click()

    await page.assertVisible(page.getByTestId('support-success'))
    await page.assertVisible(page.getByText('Message sent', { exact: true }))
    assert.lengthOf(captured.tickets, 1)
    const { email, notes } = captured.tickets[0]
    assert.equal(email.recipient_email, 'reader@example.com')
    assert.match(String(email.email_subject), /^Fanzines Support · Something isn’t working/)
    assert.include(String(email.message), 'You can reply to this email')
    assert.notInclude(JSON.stringify(email), 'Alex Maker')
    assert.notInclude(JSON.stringify(email), 'Fold marks')
    assert.include(
      notes[0],
      'Topic: Bug report | Locale: en | From: footer | Account: guest | Name: Alex Maker'
    )
    assert.include(notes[0], 'Fold marks look slightly shifted when exporting from Safari.')
  })

  test('prefills signed-in user details and links the ticket to their account ID', async ({
    visit,
    route,
    browserContext,
    assert,
  }) => {
    const captured = interceptPosthogSupport()
    const user = await UserFactory.merge({
      email: 'creator@example.com',
      fullName: 'Sam Creator',
    }).create()
    await browserContext.loginAs(user)

    const page = await visit(
      `${route('localized.support_messages.create', { locale: 'en' })}?topic=billing&from=pro`
    )

    assert.equal(await page.getByLabel(/Your email/).inputValue(), 'creator@example.com')
    assert.equal(await page.getByLabel(/Your name/).inputValue(), 'Sam Creator')
    await page.getByLabel(/Your email/).fill('preferred@example.com')
    await page.getByLabel(/Message/).fill('Can I get a PDF receipt for my Fanzines Pro order?')
    await page.getByRole('button', { name: 'Send message', exact: true }).click()

    await page.assertVisible(page.getByTestId('support-success'))
    assert.lengthOf(captured.tickets, 1)
    assert.equal(captured.tickets[0].email.recipient_distinct_id, String(user.id))
    assert.equal(captured.tickets[0].email.recipient_email, 'preferred@example.com')
  })

  test('shows direct email fallback when PostHog Support is unconfigured', async ({
    visit,
    route,
    assert,
    cleanup,
  }) => {
    const original = { ...posthogConfig }
    cleanup(() => {
      Object.assign(posthogConfig, original)
    })
    posthogConfig.projectToken = 'phc_analytics_only'
    posthogConfig.uiHost = 'https://posthog.invalid'
    posthogConfig.projectId = '12345'
    posthogConfig.supportEmailConfigId = 'sender-id'
    posthogConfig.supportApiKey = undefined

    const page = await visit(route('localized.support_messages.create', { locale: 'en' }))
    const fallback = page.getByTestId('support-unavailable')
    await page.assertVisible(fallback)
    const mailLink = fallback.getByRole('link', { name: 'Email info@fanzines.app', exact: true })
    await page.assertVisible(mailLink)
    const mailHref = await mailLink.getAttribute('href')
    assert.isTrue(mailHref?.startsWith('mailto:info@fanzines.app'))
  })

  test('preserves the message and shows mailto fallback when the private note fails after the email was sent', async ({
    visit,
    route,
    assert,
  }) => {
    interceptPosthogSupport({ noteStatus: 503 })

    const page = await visit(
      `${route('localized.support_messages.create', { locale: 'en' })}?topic=save`
    )
    const draftMessage = 'My cloud draft did not finish syncing on mobile Safari.'
    await page.getByLabel(/Your email/).fill('maker@example.com')
    await page.getByLabel(/Message/).fill(draftMessage)
    await page.getByRole('button', { name: 'Send message', exact: true }).click()

    const fallback = page.getByTestId('support-fallback-alert')
    await page.assertVisible(fallback)
    assert.equal(await page.getByLabel(/Message/).inputValue(), draftMessage)
    const mailHref = await fallback
      .getByRole('link', { name: 'Email info@fanzines.app', exact: true })
      .getAttribute('href')
    assert.isTrue(mailHref?.startsWith('mailto:info@fanzines.app?'))
    assert.include(decodeURIComponent(mailHref ?? ''), draftMessage)
  })

  test('shows mailto fallback when a blocker or network error aborts submission', async ({
    visit,
    route,
    assert,
  }) => {
    interceptPosthogSupport()

    const page = await visit(
      `${route('localized.support_messages.create', { locale: 'en' })}?topic=bug`
    )
    await page.route('**/en/support', (request) => {
      if (request.request().method() === 'POST') {
        return request.abort('blockedbyclient')
      }
      return request.continue()
    })

    const draftMessage = 'Reporting a rendering quirk even with strict extensions.'
    await page.getByLabel(/Your email/).fill('strict@example.com')
    await page.getByLabel(/Message/).fill(draftMessage)
    await page.getByRole('button', { name: 'Send message', exact: true }).click()

    const fallback = page.getByTestId('support-fallback-alert')
    await page.assertVisible(fallback)
    assert.equal(await page.getByLabel(/Message/).inputValue(), draftMessage)
  })

  test('links to support from the Pro page FAQ with topic=billing and from=pro', async ({
    visit,
    route,
    assert,
  }) => {
    interceptPosthogSupport()

    const page = await visit(route('localized.pro_pages.show', { locale: 'en' }))
    const proSupportLink = page.getByRole('link', { name: 'Contact support', exact: true })
    await page.assertVisible(proSupportLink)
    await proSupportLink.click()

    await page.assertPath(route('localized.support_messages.create', { locale: 'en' }))
    assert.equal(new URL(page.url()).search, '?topic=billing&from=pro')
    assert.equal(await page.getByLabel(/Topic/).inputValue(), 'billing')
  })

  test('links to support from the site footer with from=footer', async ({
    visit,
    route,
    assert,
  }) => {
    interceptPosthogSupport()

    const page = await visit(route('localized.home', { locale: 'en' }))
    const footerSupportLink = page
      .getByRole('contentinfo')
      .getByRole('link', { name: 'Support', exact: true })
    await page.assertVisible(footerSupportLink)
    assert.equal(await footerSupportLink.getAttribute('href'), '/en/support?from=footer')
    await footerSupportLink.click()

    await page.assertPath(route('localized.support_messages.create', { locale: 'en' }))
    assert.equal(new URL(page.url()).search, '?from=footer')
  })

  test('opens editor Help & feedback link in a new tab at {width}px without leaving the canvas')
    .with([{ width: 1280 }, { width: 390 }])
    .run(async ({ visit, route, assert }, { width }) => {
      const page = await visit(route('localized.editor', { locale: 'en' }))
      await page.setViewportSize({ width, height: 844 })
      await page.getByTestId('editor-file-menu').click()

      const helpLink = page.getByRole('menuitem', { name: 'Help & feedback', exact: true })
      await page.assertVisible(helpLink)
      assert.equal(await helpLink.getAttribute('href'), '/en/support?from=editor')
      assert.equal(await helpLink.getAttribute('target'), '_blank')
      const rel = await helpLink.getAttribute('rel')
      assert.includeMembers(rel?.split(' ') ?? [], ['noopener', 'noreferrer'])
    })

  test('opens failed-export support link in a new tab with topic=export', async (ctx) => {
    const { page } = await openFailedBlankDownload(ctx)
    const helpLink = page.getByRole('link', { name: 'Still stuck? Get help', exact: true })
    await page.assertVisible(helpLink)
    ctx.assert.equal(await helpLink.getAttribute('href'), '/en/support?topic=export&from=editor')
    ctx.assert.equal(await helpLink.getAttribute('target'), '_blank')
    const rel = await helpLink.getAttribute('rel')
    ctx.assert.includeMembers(rel?.split(' ') ?? [], ['noopener', 'noreferrer'])
  })

  test('opens failed-cloud-save support link in a new tab with topic=save', async (ctx) => {
    const { page } = await openFailedDraft(ctx)
    const helpLink = page.getByRole('link', { name: 'Get help', exact: true })
    await page.assertVisible(helpLink)
    ctx.assert.equal(await helpLink.getAttribute('href'), '/en/support?topic=save&from=editor')
    ctx.assert.equal(await helpLink.getAttribute('target'), '_blank')
    const rel = await helpLink.getAttribute('rel')
    ctx.assert.includeMembers(rel?.split(' ') ?? [], ['noopener', 'noreferrer'])
  })
})
