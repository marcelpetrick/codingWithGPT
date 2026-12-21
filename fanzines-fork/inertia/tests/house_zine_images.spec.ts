import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { test } from '@japa/runner'
import { PAGE_IDS } from '../types/zine.js'
import { HOUSE_ZINE_CLOSING_MARKET, HOUSE_ZINE_IMAGES } from '../utils/house_zine_images.js'
import {
  HOUSE_ZINE_PDF_IMAGE_SRCS,
  buildHouseZineCopy,
  createHouseZineDrafts,
} from '../utils/house_zine_pdf.js'

test.group('houseZineImages', () => {
  test('declares existing WebP variants for every responsive house zine srcset', ({ assert }) => {
    const specs = [
      ...Object.entries(HOUSE_ZINE_IMAGES),
      ['closingMarket', HOUSE_ZINE_CLOSING_MARKET] as const,
    ]

    for (const [name, spec] of specs) {
      assert.isTrue(
        existsSync(resolve(process.cwd(), 'public', spec.src.slice(1))),
        `${name}: missing fallback src "${spec.src}"`
      )

      const candidates = spec.srcset.split(',').map((entry) => entry.trim())
      assert.isAbove(candidates.length, 1, `${name}: expected multiple srcset candidates`)

      for (const candidate of candidates) {
        const [url, descriptor] = candidate.split(/\s+/)
        assert.match(descriptor ?? '', /^\d+w$/, `${name}: invalid descriptor "${candidate}"`)
        assert.isTrue(
          url.startsWith('/images/house/'),
          `${name}: unexpected srcset candidate "${url}"`
        )
        assert.isTrue(
          existsSync(resolve(process.cwd(), 'public', url.slice(1))),
          `${name}: missing public asset "${url}"`
        )
      }
    }
  })

  test('preserves full-resolution house assets for PDF export without precaching them on SW install', ({
    assert,
  }) => {
    const swSource = readFileSync(resolve(process.cwd(), 'public/sw.js'), 'utf8')
    const { pages } = createHouseZineDrafts(
      buildHouseZineCopy(
        (key) => key,
        (pageId) => pageId
      )
    )

    const pdfImages = new Set<string>()
    for (const pageId of PAGE_IDS) {
      for (const draft of pages[pageId]) {
        if ((draft.type === 'rect' || draft.type === 'circle') && draft.fillImage) {
          pdfImages.add(draft.fillImage.src)
        }
      }
    }

    assert.sameMembers(Array.from(pdfImages), [...HOUSE_ZINE_PDF_IMAGE_SRCS])

    for (const src of pdfImages) {
      assert.isTrue(
        existsSync(resolve(process.cwd(), 'public', src.slice(1))),
        `missing full-resolution PDF asset "${src}"`
      )
      assert.notInclude(
        swSource,
        `'${src}'`,
        `"${src}" should not be eagerly precached on landing SW install`
      )
    }
  })
})
