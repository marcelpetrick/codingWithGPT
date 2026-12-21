import { test } from '@japa/runner'
import { urlFor } from '@adonisjs/core/services/url_builder'
import env from '#start/env'

const baseUrl = `http://${env.get('HOST')}:${env.get('PORT')}`

test.group('A2A Agent Card', () => {
  test('serves a valid A2A Agent Card JSON document at /.well-known/agent-card.json', async ({
    assert,
  }) => {
    const path = urlFor('show_agent_card')
    assert.equal(path, '/.well-known/agent-card.json')

    const response = await fetch(`${baseUrl}${path}`)

    assert.equal(response.status, 200)
    assert.include(response.headers.get('content-type') ?? '', 'application/json')
    assert.equal(response.headers.get('access-control-allow-origin'), '*')
    assert.include(response.headers.get('cache-control') ?? '', 'public')

    assert.isFalse(response.headers.has('set-cookie'))

    const card = (await response.json()) as {
      name: string
      version: string
      description: string
      provider: { organization: string; url: string }
      documentationUrl: string
      iconUrl: string
      supportedInterfaces: Array<{
        url: string
        protocolBinding: string
        protocolVersion: string
      }>
      capabilities: {
        streaming: boolean
        pushNotifications: boolean
        stateTransitionHistory: boolean
      }
      defaultInputModes: string[]
      defaultOutputModes: string[]
      skills: Array<{
        id: string
        name: string
        description: string
        tags: string[]
        examples: string[]
        inputModes: string[]
        outputModes: string[]
      }>
    }
    const expectedOrigin = env.get('APP_URL').replace(/\/+$/, '')

    assert.equal(card.name, 'Fanzines')
    assert.equal(card.version, '1.0.0')
    assert.include(card.description, '8-page A4 zine')
    assert.deepEqual(card.provider, { organization: 'Fanzines', url: expectedOrigin })
    assert.equal(card.documentationUrl, `${expectedOrigin}/llms.txt`)
    assert.equal(card.iconUrl, `${expectedOrigin}/icons/icon-512.png`)

    assert.deepEqual(card.supportedInterfaces, [
      {
        url: expectedOrigin,
        protocolBinding: 'HTTP+JSON',
        protocolVersion: '1.0',
      },
    ])

    assert.deepEqual(card.capabilities, {
      streaming: false,
      pushNotifications: false,
      stateTransitionHistory: false,
    })
    assert.deepEqual(card.defaultInputModes, ['text/plain', 'application/json'])
    assert.deepEqual(card.defaultOutputModes, ['application/json', 'text/html', 'application/pdf'])

    assert.deepEqual(
      card.skills.map((skill) => skill.id),
      [
        'design-a4-zine',
        'export-print-a4-pdf',
        'export-digital-and-social',
        'publish-shareable-zine',
      ]
    )
  })
})
