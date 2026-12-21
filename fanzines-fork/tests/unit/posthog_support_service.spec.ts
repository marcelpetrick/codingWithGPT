import { test } from '@japa/runner'
import posthogConfig from '#config/posthog'
import PosthogSupportService from '#services/posthog_support_service'
import { interceptPosthogSupport } from '#tests/helpers/posthog_support'
import type { SupportMessageSubmission } from '../../types/support.js'

const submission: SupportMessageSubmission = {
  topic: 'export',
  email: 'maker@example.com',
  message: 'My A4 PDF margins look slightly cropped on Safari.',
  locale: 'en',
  subject: 'Fanzines Support · Printing, PDF & exports',
  acknowledgement: 'A Fanzines support request was opened with this email address.',
}

test.group('PosthogSupportService', () => {
  test('does not send an email without a configured sender', async ({ assert }) => {
    const { tickets } = interceptPosthogSupport()
    posthogConfig.supportEmailConfigId = ''
    const result = await new PosthogSupportService().submitMessage(submission)
    assert.isNull(result)
    assert.isEmpty(tickets)
  })

  test('an identical retry reuses the ticket and private note', async ({ assert }) => {
    const { tickets } = interceptPosthogSupport()
    const service = new PosthogSupportService()
    const first = await service.submitMessage(submission)
    const retry = await service.submitMessage(submission)
    assert.isNotNull(first)
    assert.equal(retry, first)
    assert.lengthOf(tickets, 1)
    assert.lengthOf(tickets[0].notes, 1)
  })

  test('separate requests from the same person on one topic open separate tickets', async ({
    assert,
  }) => {
    const { tickets } = interceptPosthogSupport()
    const service = new PosthogSupportService()
    await service.submitMessage(submission)
    await service.submitMessage({ ...submission, message: 'Another issue exporting my PDF.' })
    assert.lengthOf(tickets, 2)
    assert.include(tickets[1].notes[0], 'Another issue exporting my PDF.')
  })

  test('reports failure when PostHog cannot confirm submission ({reason})')
    .with([
      { reason: 'invalid credentials', options: { composeStatus: 401 } },
      { reason: 'compose still in progress', options: { composeStatus: 409 } },
      { reason: 'invalid ticket ID', options: { invalidTicket: true } },
      { reason: 'note privacy not confirmed', options: { invalidNote: true } },
      { reason: 'network error', options: { failNetwork: true } },
    ])
    .run(async ({ assert }, { options }) => {
      interceptPosthogSupport(options)
      const result = await new PosthogSupportService().submitMessage(submission)
      assert.isNull(result)
    })
})
