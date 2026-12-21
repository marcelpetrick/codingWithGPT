import { mkdtempDisposable, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { test } from '@japa/runner'
import { urlFor } from '@adonisjs/core/services/url_builder'
import env from '#start/env'
import billingConfig from '#config/billing'
import { LOCALES } from '#values/locales'
import { readDiscoveryPage } from '#tests/helpers/discovery'
import { useTestProPricing } from '#tests/helpers/entitlement_fixtures'

const origin = `http://${env.get('HOST')}:${env.get('PORT')}`
const repository = 'https://github.com/krthr/fanzines.app'

// These paths are the public contract advertised in the sitemap.
const pages = LOCALES.map(({ code, language, isDefault }) => {
  const prefix = isDefault ? '' : `/${code}`
  return {
    code,
    language,
    home: prefix || '/',
    pro: `${prefix}/pro`,
    comparison: `${prefix}/electric-zine-maker-alternative`,
    guide: `${prefix}/guide`,
    editor: `${prefix}/editor`,
  }
})

test.group('Public discovery', () => {
  test('serves the shipped index with the bundled catalog', async ({ assert }) => {
    const response = await fetch(origin + urlFor('show_llm_index'))
    const text = await readFile(new URL('../../public/llms.txt', import.meta.url), 'utf8')
    assert.equal(await response.text(), text)
  })

  test('uses the same changed default across the index and homepage for {code}')
    .with(pages)
    .run(async ({ assert, cleanup }, { home }) => {
      const original = billingConfig.pricingFile
      cleanup(() => {
        billingConfig.pricingFile = original
      })
      // flow-allow testing.md: isolate the live catalog edit without modifying the shipped pricing file
      await using directory = await mkdtempDisposable(join(tmpdir(), 'discovery-prices-'))
      billingConfig.pricingFile = pathToFileURL(join(directory.path, 'pro.json'))
      await writeFile(
        billingConfig.pricingFile,
        JSON.stringify({
          default: { currency: 'USD', annual: 925, once: 2900 },
          markets: [],
        })
      )
      const index = await fetch(origin + urlFor('show_llm_index'))
      const text = await index.text()
      assert.include(text, '$9.25/year')
      assert.include(text, '$29.00 one-time')
      const { app, node, main } = await readDiscoveryPage(home)
      assert.deepEqual(
        app.offers.map((offer: { price: string }) => offer.price),
        ['0', '9.25', '29.00']
      )
      assert.notMatch(main + JSON.stringify(node('FAQPage')), /(?:9|29)[.,]99\b/)
    })

  test('serves {path} without cookies for public caching')
    .with([
      { path: '/pricing.md', type: 'text/markdown' },
      { path: '/llms.txt', type: 'text/plain' },
    ])
    .run(async ({ assert }, { path, type }) => {
      const response = await fetch(origin + path)
      assert.equal(response.status, 200)
      assert.equal(response.headers.get('content-type'), type + '; charset=utf-8')
      assert.include(response.headers.get('cache-control') ?? '', 'public, max-age=')
      assert.isFalse(response.headers.has('set-cookie'))
    })

  test('serves the same Markdown catalog in every country', async ({ assert }) => {
    const path = urlFor('show_pricing')
    const response = await fetch(origin + path, { headers: { 'cf-ipcountry': 'BR' } })
    const defaultResponse = await fetch(origin + path)
    assert.equal(await response.text(), await defaultResponse.text())
  })

  test('publishes the image allowances and retention policy', async ({ assert }) => {
    const response = await fetch(origin + urlFor('show_pricing'))
    const text = await response.text()
    assert.include(text, 'no limit on the number of cloud fanzines')
    assert.include(text, '50 MB')
    assert.include(text, '1 GB')
    assert.include(text, 'Zero Lock-In')
  })

  test('publishes annual and lifetime prices for every market', async ({ assert }) => {
    const response = await fetch(origin + urlFor('show_pricing'))
    const text = await response.text()
    assert.include(text, '| Default | USD | 9.99 | 29.99 |')
    assert.include(
      text,
      '| AR, BO, CL, CR, DO, EC, GT, HN, NI, PA, PE, PY, SV, UY, VE | USD | 3.99 | 11.99 |'
    )
    assert.include(text, '| GB | GBP | 8.99 | 24.99 |')
    assert.include(text, '| IN | INR | 399.00 | 1199.00 |')
    assert.include(text, '| MX | MXN | 99.00 | 299.00 |')
    assert.include(
      text,
      '| AT, BE, BG, CY, DE, EE, ES, FI, FR, GR, HR, IE, IT, LT, LU, LV, MT, NL, PT, SI, SK | EUR | 9.99 | 29.99 |'
    )
    assert.include(text, '| BR | BRL | 24.90 | 74.90 |')
    assert.include(text, '| CO | COP | 19900.00 | 59900.00 |')
  })

  test('uses the live catalog and respects zero-decimal currencies', async ({
    assert,
    cleanup,
  }) => {
    cleanup(useTestProPricing())
    const response = await fetch(origin + urlFor('show_pricing'))
    assert.include(await response.text(), '| JP | JPY | 1100 | 3300 |')
  })

  test('keeps {path} available without quoting stale prices when the catalog is missing')
    .with([{ path: '/editor' }, { path: '/llms.txt' }])
    .run(async ({ assert, cleanup }, { path }) => {
      const original = billingConfig.pricingFile
      cleanup(() => {
        billingConfig.pricingFile = original
      })
      billingConfig.pricingFile = new URL('../fixtures/missing-prices.json', import.meta.url)
      const response = await fetch(origin + path)
      assert.equal(response.status, 200)
      const text = await response.text()
      if (path === '/llms.txt') {
        assert.include(text, 'https://fanzines.app/pricing.md')
        assert.notInclude(text, 'Default Pro prices')
        return
      }
      const app = JSON.parse(text.match(/id="fanzines-jsonld"[^>]*>(.*?)<\/script>/s)![1])
      assert.isTrue(app.isAccessibleForFree)
      assert.notProperty(app, 'offers')
    })

  test('links every comparison translation from {code}')
    .with(pages)
    .run(async ({ assert }, { comparison }) => {
      const { html } = await readDiscoveryPage(comparison)
      assert.include(html, `rel="canonical" href="https://fanzines.app${comparison}"`)
      for (const alternate of pages) {
        assert.include(
          html,
          `hreflang="${alternate.language}" href="https://fanzines.app${alternate.comparison}"`
        )
      }
    })

  test('identifies both tools in the {code} comparison')
    .with(pages)
    .run(async ({ assert }, { comparison, language, editor }) => {
      const { main, node } = await readDiscoveryPage(comparison)
      assert.include(main, '<table')
      assert.include(main, 'https://alienmelon.itch.io/electric-zine-maker')
      assert.include(main, `href="${editor}"`)
      assert.notInclude(main, '>comparison.')
      const page = node('WebPage')
      assert.equal(page.url, 'https://fanzines.app' + comparison)
      assert.equal(page.inLanguage, language)
      assert.equal(page.about[1].name, 'Electric Zine Maker')
    })

  const faqPages = pages.flatMap(({ home, pro, comparison }) => [
    { path: home, comparison, count: 8 },
    { path: pro, comparison, count: 5 },
  ])
  test('exposes discovery links on {path}')
    .with(faqPages)
    .run(async ({ assert }, { path, comparison }) => {
      const { html, app } = await readDiscoveryPage(path)
      assert.include(html, 'href="/.well-known/agent-card.json"')
      assert.include(html, `href="${comparison}"`)
      assert.equal(app.isBasedOn.codeRepository, repository)
      assert.include(app.publisher.sameAs, repository)
    })

  test('links the Markdown alternate from {pro}')
    .with(pages)
    .run(async ({ assert }, { pro }) => {
      const { html } = await readDiscoveryPage(pro)
      assert.include(html, 'type="text/markdown" href="/pricing.md"')
    })

  test('matches the visible Brazilian prices with offers on {pro}')
    .with(pages)
    .run(async ({ assert }, { pro, language }) => {
      const { main, app } = await readDiscoveryPage(pro)
      assert.deepEqual(
        app.offers.map((offer: { price: string }) => offer.price),
        ['0', '24.90', '74.90']
      )
      assert.equal(app.offers[1].priceSpecification.billingDuration, 'P1Y')
      const amounts = Array.from(
        main.matchAll(/class="plan-price-amount"[^>]*>([^<]+)</g),
        (match) => match[1]
      )
      assert.lengthOf(amounts, 3)
      for (const [i, offer] of app.offers.entries()) {
        assert.equal(offer.priceCurrency, 'BRL')
        assert.equal(offer.url, 'https://fanzines.app' + pro)
        const formatter = new Intl.NumberFormat(language, {
          style: 'currency',
          currency: offer.priceCurrency,
          trailingZeroDisplay: 'stripIfInteger',
        })
        assert.equal(amounts[i], formatter.format(Number(offer.price)))
      }
    })

  test('matches visible FAQ answers on {path}')
    .with(faqPages)
    .run(async ({ assert }, { path, count }) => {
      const { main, node } = await readDiscoveryPage(path)
      const faq = node('FAQPage')
      assert.lengthOf(faq.mainEntity, count)
      const visible = main
        .replace(/<[^>]*>/g, '')
        .replaceAll('&#39;', "'")
        .replaceAll('&amp;', '&')
        .replaceAll('&quot;', '"')
      for (const item of faq.mainEntity) {
        assert.include(visible, item.name)
        assert.include(visible, item.acceptedAnswer.text)
      }
    })

  test('dates the guide in {code}')
    .with(pages)
    .run(async ({ assert }, { guide }) => {
      const { node } = await readDiscoveryPage(guide)
      const article = node('Article')
      assert.equal(article.datePublished, '2026-12-11')
      assert.isAtLeast(Date.parse(article.dateModified), Date.parse(article.datePublished))
    })

  test('attributes folding instructions in {code}')
    .with(pages)
    .run(async ({ assert }, { guide }) => {
      const { node } = await readDiscoveryPage(guide)
      assert.include(node('HowTo').step[0].text, 'Fanzines')
    })
})
