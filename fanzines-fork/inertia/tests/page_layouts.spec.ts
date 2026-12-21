import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { test } from '@japa/runner'
import { FONT_OPTIONS, IMAGE_FILTERS } from '../types/zine.js'
import { parseHex } from '../utils/page_background.js'
import {
  PAGE_LAYOUTS,
  PAGE_LAYOUT_CATEGORIES,
  TEMPLATE_PLACEHOLDER_IMAGE_SRCS,
} from '../utils/page_layouts.js'
import { PAGE_H, PAGE_W, SAFE_MARGIN, getRotatedBounds } from '../utils/zine_layout.js'
import { MIN_PATTERN_SPACING, hasPaint } from '../utils/zine_shapes.js'
import { interpolateSampleCopy, loadLocaleLayouts } from './helpers.js'

const LOCALES = loadLocaleLayouts()
const DEFAULT_LOCALE = LOCALES.find(({ localeName }) => localeName === 'es')!

test.group('pageLayouts', () => {
  test('registers unique layout ids with valid hex backgrounds', ({ assert }) => {
    const ids = PAGE_LAYOUTS.map((layout) => layout.id)
    assert.equal(new Set(ids).size, PAGE_LAYOUTS.length)

    for (const layout of PAGE_LAYOUTS) {
      if ('backgroundColor' in layout && layout.backgroundColor) {
        assert.isNotNull(
          parseHex(layout.backgroundColor),
          `${layout.id}: invalid backgroundColor "${layout.backgroundColor}"`
        )
      }
    }
  })

  test('resolves every category, layout name, and copy key in the default locale', ({ assert }) => {
    const { localeName, localeLayouts } = DEFAULT_LOCALE

    for (const category of PAGE_LAYOUT_CATEGORIES) {
      const label = localeLayouts.categories[category]
      assert.isString(label, `${localeName}: missing category label for "${category}"`)
      assert.isAbove(label.trim().length, 0)
    }

    for (const layout of PAGE_LAYOUTS) {
      const name = localeLayouts.names[layout.id]
      assert.isString(name, `${localeName}: missing layout name for "${layout.id}"`)
      assert.isAbove(name.trim().length, 0)

      const requestedKeys = new Set<string>()
      const layoutCopy = localeLayouts.copy[layout.id]

      layout.build((key) => {
        requestedKeys.add(key)
        const value = layoutCopy?.[key]
        assert.isString(value, `${localeName}: missing copy key "${layout.id}.${key}"`)
        assert.isAbove(value.trim().length, 0)
        return interpolateSampleCopy(value)
      })

      if (requestedKeys.size > 0) {
        assert.deepEqual(Object.keys(layoutCopy ?? {}).sort(), [...requestedKeys].sort())
      } else {
        assert.isUndefined(layoutCopy)
      }
    }
  })

  test('builds valid elements within the 5 mm safe margin for every layout in {localeName}')
    .with(LOCALES)
    .run(({ assert }, { localeName, localeLayouts }) => {
      const epsilon = 1e-6
      const swSource = readFileSync(resolve(process.cwd(), 'public/sw.js'), 'utf8')

      for (const layout of PAGE_LAYOUTS) {
        const drafts = layout.build((key) =>
          interpolateSampleCopy(localeLayouts.copy[layout.id]?.[key] ?? '')
        )
        assert.isAbove(
          drafts.length,
          0,
          `${localeName}/${layout.id}: expected at least one element`
        )

        for (const draft of drafts) {
          assert.isTrue(Number.isFinite(draft.x))
          assert.isTrue(Number.isFinite(draft.y))
          assert.isAbove(draft.width, 0)

          if (draft.type === 'line') {
            assert.equal(draft.height, 0)
            assert.isTrue(hasPaint(draft.stroke))
          } else {
            assert.isAbove(draft.height, 0)
          }

          if (draft.type === 'text') {
            assert.include(FONT_OPTIONS, draft.fontFamily)
            assert.isTrue(hasPaint(draft.fill))
          }

          if (draft.type === 'pattern') {
            assert.isAtLeast(draft.spacing, MIN_PATTERN_SPACING)
          }

          if ((draft.type === 'rect' || draft.type === 'circle') && draft.fillImage) {
            assert.isAbove(draft.fillImage.naturalWidth, 0)
            assert.isAbove(draft.fillImage.naturalHeight, 0)
            assert.isTrue(
              draft.fillImage.src.startsWith('/images/templates/'),
              `${localeName}/${layout.id}: unexpected fillImage src "${draft.fillImage.src}"`
            )
            assert.isTrue(
              existsSync(resolve(process.cwd(), 'public', draft.fillImage.src.slice(1))),
              `${localeName}/${layout.id}: missing public asset "${draft.fillImage.src}"`
            )
            assert.include(
              TEMPLATE_PLACEHOLDER_IMAGE_SRCS,
              draft.fillImage.src,
              `${localeName}/${layout.id}: missing "${draft.fillImage.src}" from TEMPLATE_PLACEHOLDER_IMAGE_SRCS`
            )
            assert.notInclude(
              swSource,
              `'${draft.fillImage.src}'`,
              `${localeName}/${layout.id}: "${draft.fillImage.src}" should be warmed in the editor, not precached on landing install`
            )
            if (draft.fillImage.filter) {
              assert.include(IMAGE_FILTERS, draft.fillImage.filter)
            }
            if (draft.fillImage.risographColor) {
              assert.isNotNull(parseHex(draft.fillImage.risographColor))
            }
          }

          const bounds = getRotatedBounds(draft)
          assert.isAtLeast(bounds.left, SAFE_MARGIN - epsilon)
          assert.isAtMost(bounds.right, PAGE_W - SAFE_MARGIN + epsilon)
          assert.isAtLeast(bounds.top, SAFE_MARGIN - epsilon)
          assert.isAtMost(bounds.bottom, PAGE_H - SAFE_MARGIN + epsilon)
        }
      }
    })
})
