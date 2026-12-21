import { readFileSync } from 'node:fs'
import { test } from '@japa/runner'
import { formatI18nMessage } from '../i18n/index.js'
import { listLocaleCodes, loadFlattenedLocale } from './helpers.js'

test.group('formatI18nMessage', () => {
  test('keeps every locale catalog aligned with the default locale keys', ({ assert }) => {
    const defaultKeys = Object.keys(loadFlattenedLocale('es')).sort()

    for (const code of listLocaleCodes()) {
      const keys = Object.keys(loadFlattenedLocale(code)).sort()
      assert.deepEqual(keys, defaultKeys, `${code}: locale keys differ from es`)
    }
  })

  test('formats interpolated messages and falls back to missing keys', ({ assert }) => {
    const en = loadFlattenedLocale('en')

    assert.equal(
      formatI18nMessage(en, 'en', 'editor.topbar.progress', { filled: 3, total: 8 }),
      '3 of 8 pages'
    )
    assert.equal(formatI18nMessage(en, 'en', 'missing.key'), 'missing.key')
  })

  test('formats ICU plural messages for singular and plural counts', ({ assert }) => {
    const en = loadFlattenedLocale('en')
    const fr = loadFlattenedLocale('fr')

    assert.equal(formatI18nMessage(en, 'en', 'editor.drop.title', 1), 'Drop the photo')
    assert.equal(formatI18nMessage(en, 'en', 'editor.drop.title', 4), 'Drop the 4 photos')
    assert.equal(formatI18nMessage(fr, 'fr', 'editor.import.skipped', 1), '1 fichier a été ignoré')
    assert.equal(
      formatI18nMessage(fr, 'fr', 'editor.import.skipped', 3),
      '3 fichiers ont été ignorés'
    )
  })

  test('keeps llms.txt and sitemap alternates in sync with localized pages', ({ assert }) => {
    const llms = readFileSync(new URL('../../public/llms.txt', import.meta.url), 'utf-8')
    const pages = {
      '': 'home',
      '/editor': 'editorPage',
      '/templates': 'templates',
      '/guide': 'guide',
      '/electric-zine-maker-alternative': 'comparison',
      '/pro': 'pro',
      '/support': 'support',
      '/privacy': 'legal.privacy',
      '/terms': 'legal.terms',
    }
    const sitemap = readFileSync(new URL('../../public/sitemap.xml', import.meta.url), 'utf-8')
    const entries = Array.from(sitemap.matchAll(/<url>([\s\S]*?)<\/url>/g), (match) => match[1])
    const expectedCount = listLocaleCodes().length * Object.keys(pages).length
    assert.lengthOf(entries, expectedCount)
    assert.lengthOf(llms.match(/\| Fanzines\]\(/g) ?? [], expectedCount)
    assert.include(llms, 'https://fanzines.app/pricing.md')
    assert.include(llms, 'https://fanzines.app/.well-known/agent-card.json')
    assert.include(llms, 'https://github.com/krthr/fanzines.app')
    assert.include(llms, 'Zero Lock-In')
    assert.include(llms, '50 MB of image storage')
    assert.include(llms, '1 GB of image storage')
    assert.include(llms, '$9.99/year')
    assert.include(llms, '$29.99 one-time')
    assert.include(llms, '## Capabilities')
    assert.include(llms, 'Print-ready A4 PDF')
    assert.include(llms, 'Digital reading PDF')
    assert.include(llms, 'Social carousel export')
    assert.include(llms, '.fanzine')
    assert.include(llms, 'cloud drafts')
    assert.include(llms, '/z/:publicId')

    for (const code of listLocaleCodes()) {
      const messages = loadFlattenedLocale(code)
      const prefix = code === 'es' ? '' : `/${code}`

      for (const [path, section] of Object.entries(pages)) {
        const url = `https://fanzines.app${prefix}${path || (prefix ? '' : '/')}`
        const expected = `- [${messages[section + '.seo.title']} | Fanzines](${url}): ${messages[section + '.seo.description']}`
        assert.include(llms, expected, `${url} out of sync in public/llms.txt`)
        const entry = entries.find((item) => item.includes(`<loc>${url}</loc>`))
        assert.exists(entry, url)
        const alternates = {
          'x-default': '',
          'es': '',
          'en': '/en',
          'fr': '/fr',
          'pt': '/pt-br',
          'pt-BR': '/pt-br',
        }
        for (const [lang, segment] of Object.entries(alternates)) {
          const href = `https://fanzines.app${segment}${path || (segment ? '' : '/')}`
          assert.include(entry, `hreflang="${lang}" href="${href}"`, url)
        }
      }
    }
  })
})
