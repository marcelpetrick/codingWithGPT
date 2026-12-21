import { test } from '@japa/runner'
import { PAGE_IDS } from '../types/zine.js'
import { getDigitalPdfPageSpecs } from '../utils/export_pdf.js'

test.group('exportPdf', () => {
  test('builds 8 portrait A5 pages in reading order for the pages layout', ({ assert }) => {
    const specs = getDigitalPdfPageSpecs('pages')

    assert.lengthOf(specs, 8)
    assert.deepEqual(
      specs.map((spec) => spec.pageIds),
      PAGE_IDS.map((pageId) => [pageId])
    )

    for (const spec of specs) {
      assert.equal(spec.orientation, 'portrait')
      assert.closeTo(spec.widthMm, 148.5, 1e-6)
      assert.closeTo(spec.heightMm, 210, 1e-6)
    }
  })

  test('builds 5 mixed portrait A5 and landscape A4 pages for the spreads layout', ({ assert }) => {
    const specs = getDigitalPdfPageSpecs('spreads')

    assert.deepEqual(specs, [
      {
        pageIds: ['front-cover'],
        widthMm: 148.5,
        heightMm: 210,
        orientation: 'portrait',
      },
      {
        pageIds: ['p1', 'p2'],
        widthMm: 297,
        heightMm: 210,
        orientation: 'landscape',
      },
      {
        pageIds: ['p3', 'p4'],
        widthMm: 297,
        heightMm: 210,
        orientation: 'landscape',
      },
      {
        pageIds: ['p5', 'p6'],
        widthMm: 297,
        heightMm: 210,
        orientation: 'landscape',
      },
      {
        pageIds: ['back-cover'],
        widthMm: 148.5,
        heightMm: 210,
        orientation: 'portrait',
      },
    ])

    assert.deepEqual(
      specs.flatMap((spec) => spec.pageIds),
      [...PAGE_IDS]
    )
  })
})
