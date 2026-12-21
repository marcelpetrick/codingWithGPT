import type { BrowserContext } from 'playwright'
import { captureBrowserAnalytics } from '#tests/helpers/browser_analytics'

const prompts = {
  start: ['01a26b74-f0b4-0000-0434-fdd51c61881e', 'Is anything stopping you from getting started?'],
  pro: ['01a26b75-0d22-0000-f48c-9a84bb4f7a68', 'What would make Pro worth paying for?'],
  publish: ['01a26b74-ff59-0000-a10b-e1e1dce6b3a9', 'What are you planning to do with your zine?'],
  returning: ['01a26b75-1a60-0000-4c61-acc921759f83', 'What keeps you coming back to Fanzines?'],
  export: ['01a26b74-c808-0000-40dd-c01a7fa0c499', 'How easy was it to create your zine?'],
  use: ['01a26b75-2823-0000-65fe-aa05bb873569', 'What are you using Fanzines for?'],
}

export async function captureCreatorSurveys(
  browserContext: BrowserContext,
  { sample = false, eligible = true, draft = false, archived = false } = {}
) {
  await browserContext.clock.install()
  const surveys = Object.entries(prompts).map(([key, [id, question]]) => ({
    id,
    archived,
    type: 'api',
    schedule: 'once',
    current_iteration: null,
    start_date: draft ? null : '2025-01-01T00:00:00Z',
    end_date: null,
    feature_flag_keys: [
      { key: 'internal_targeting_flag_key', value: 'eligible' },
      { key: 'targeting_flag_key', value: key === 'use' ? 'sample' : null },
    ],
    questions: [
      {
        id: 'test-question',
        question,
        buttonText: 'Send',
        type: key === 'export' ? 'rating' : key === 'use' ? 'single_choice' : 'open',
        scale: 5,
        choices: ['Teaching/classroom', 'Other'],
        translations: {
          // Only the use-case survey is available in Spanish in this fixture.
          'es':
            key === 'use'
              ? { question: '¿Para qué usas Fanzines?', choices: ['Enseñanza o clases', 'Otro'] }
              : undefined,
          'fr': { question: 'Quelque chose t’empêche de commencer ?', buttonText: 'Envoyer' },
          'pt-br': { question: 'Algo está impedindo você de começar?', buttonText: 'Enviar' },
        },
      },
    ],
  }))
  const loaded = Promise.all(
    ['/flags/', '/api/surveys/'].map((path) =>
      browserContext
        .waitForEvent('response', (r) => r.url().includes('/ingest' + path))
        .then((r) => r.finished())
    )
  )
  const analytics = await captureBrowserAnalytics(browserContext, {
    surveys,
    flags: { eligible, sample },
  })
  return { ...analytics, loaded }
}
