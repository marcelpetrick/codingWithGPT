import { test } from '@japa/runner'
import { PAGE_IDS } from '../types/zine.js'
import { getSocialCarouselSlides } from '../utils/export_social.js'

test.group('exportSocial', () => {
  test('plans 5 ordered carousel slides with exact filenames and reading-order pages', ({
    assert,
  }) => {
    const slides = getSocialCarouselSlides('4:5')

    assert.lengthOf(slides, 5)
    assert.deepEqual(
      slides.map((slide) => ({ filename: slide.filename, pageIds: slide.pageIds })),
      [
        { filename: '01-cover.png', pageIds: ['front-cover'] },
        { filename: '02-spread-1-2.png', pageIds: ['p1', 'p2'] },
        { filename: '03-spread-3-4.png', pageIds: ['p3', 'p4'] },
        { filename: '04-spread-5-6.png', pageIds: ['p5', 'p6'] },
        { filename: '05-back-cover.png', pageIds: ['back-cover'] },
      ]
    )
    assert.deepEqual(
      slides.flatMap((slide) => slide.pageIds),
      [...PAGE_IDS]
    )
  })

  test('centers every slide cleanly with breathing room and exact A7 panel ratio ({aspect})')
    .with([
      { aspect: '4:5' as const, expectedWidth: 1080, expectedHeight: 1350 },
      { aspect: '1:1' as const, expectedWidth: 1080, expectedHeight: 1080 },
      { aspect: '9:16' as const, expectedWidth: 1080, expectedHeight: 1920 },
    ])
    .run(({ assert }, { aspect, expectedWidth, expectedHeight }) => {
      const slides = getSocialCarouselSlides(aspect)
      const a7PanelRatio = 74.25 / 105

      for (const slide of slides) {
        const totalWidth = slide.pageWidth * slide.pageIds.length
        const minPadX = expectedWidth * 0.08
        const minPadY = expectedHeight * 0.08

        assert.equal(slide.width, expectedWidth)
        assert.equal(slide.height, expectedHeight)
        assert.closeTo(slide.pageWidth / slide.pageHeight, a7PanelRatio, 1e-8)
        assert.closeTo(slide.x, (expectedWidth - totalWidth) / 2, 1e-6)
        assert.closeTo(slide.y, (expectedHeight - slide.pageHeight) / 2, 1e-6)
        assert.isAtLeast(slide.x, minPadX)
        assert.isAtLeast(slide.y, minPadY)
        assert.isAtMost(slide.x + totalWidth, expectedWidth - minPadX)
        assert.isAtMost(slide.y + slide.pageHeight, expectedHeight - minPadY)
      }
    })
})
