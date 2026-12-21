import { test } from '@japa/runner'
import { FONT_OPTIONS, NO_PAINT, type ZineElementDraft } from '../types/zine.js'
import {
  EDITOR_FONTS_STYLESHEET_HREF,
  FONT_CATEGORIES,
  ZINE_FONTS,
  ensureFontLoaded,
  ensureFontStylesheet,
  ensureZineFontsLoaded,
  formatFontLoadDescriptor,
  getNonAsciiSignature,
  isWebFont,
  resetFontLoadCache,
} from '../utils/zine_fonts.js'
import { loadLocaleFontCategories } from './helpers.js'

const DEFAULT_FONT_CATEGORIES = loadLocaleFontCategories().find(
  ({ localeName }) => localeName === 'es'
)!

test.group('zineFonts', (group) => {
  group.each.setup(() => {
    resetFontLoadCache()
    return () => resetFontLoadCache()
  })

  test('includes every curated web font in the editor Google Fonts stylesheet', ({ assert }) => {
    const editorStylesheetUrl = new URL(EDITOR_FONTS_STYLESHEET_HREF)
    assert.equal(editorStylesheetUrl.searchParams.get('display'), 'swap')
    const editorStylesheetFamilies = new Set(
      editorStylesheetUrl.searchParams.getAll('family').map((entry) => entry.split(':')[0])
    )

    for (const family of FONT_OPTIONS) {
      const meta = ZINE_FONTS[family]
      assert.equal(meta.family, family)
      assert.isAbove(meta.fallback.trim().length, 0)

      if (meta.isWebFont) {
        assert.isTrue(
          editorStylesheetFamilies.has(family),
          `missing "${family}" from EDITOR_FONTS_STYLESHEET_HREF`
        )
      }
    }
  })

  test('defines non-empty localized font category labels in the default locale', ({ assert }) => {
    const { localeName, fontCategories } = DEFAULT_FONT_CATEGORIES
    assert.deepEqual(Object.keys(fontCategories).sort(), [...FONT_CATEGORIES].sort())

    for (const category of FONT_CATEGORIES) {
      const label = fontCategories[category]
      assert.isString(label, `${localeName}: missing font category label for "${category}"`)
      assert.isAbove(label.trim().length, 0)
    }
  })

  test('skips loading when document.fonts is unavailable or font is a system font', async ({
    assert,
  }) => {
    const requested: string[] = []
    const fontSet = {
      load: async (descriptor: string) => {
        requested.push(descriptor)
        return [{}]
      },
    }

    await ensureFontLoaded('Anton', 'normal', { fontSet: null })
    await ensureFontLoaded('Anton', 'normal')

    for (const systemFont of ['Impact', 'Georgia', 'Courier New', 'Arial'] as const) {
      assert.isFalse(isWebFont(systemFont))
      await ensureFontLoaded(systemFont, 'bold', { fontSet })
    }

    assert.deepEqual(requested, [])
  })

  test('loads web fonts by style and deduplicates concurrent and repeated calls', async ({
    assert,
  }) => {
    const requested: string[] = []
    const pendingFirstLoad = Promise.withResolvers<ReadonlyArray<unknown>>()

    const fontSet = {
      load: (descriptor: string) => {
        requested.push(descriptor)
        if (descriptor === formatFontLoadDescriptor('Playfair Display', 'italic')) {
          return pendingFirstLoad.promise
        }
        return Promise.resolve([{}])
      },
    }

    const first = ensureFontLoaded('Playfair Display', 'italic', { fontSet })
    const concurrent = ensureFontLoaded('Playfair Display', 'italic', { fontSet })

    assert.equal(requested.length, 1)
    pendingFirstLoad.resolve([{}])
    await Promise.all([first, concurrent])

    await ensureFontLoaded('Playfair Display', 'italic', { fontSet })
    await ensureFontLoaded('Playfair Display', 'bold', { fontSet })

    assert.deepEqual(requested, [
      'italic 400 16px "Playfair Display"',
      '700 16px "Playfair Display"',
    ])
  })

  test('evicts empty font matches, rejections, and synchronous throws so retries succeed', async ({
    assert,
  }) => {
    let attempts = 0
    const fontSet = {
      load: (descriptor: string) => {
        attempts += 1
        if (attempts === 1) return Promise.resolve([])
        if (attempts === 2) throw new Error('Synchronous failure')
        if (attempts === 3) return Promise.reject(new Error('Network error'))
        return Promise.resolve([{ descriptor }])
      },
    }

    await ensureFontLoaded('Caveat', 'normal', { fontSet, waitForStylesheets: async () => false })
    await ensureFontLoaded('Caveat', 'normal', { fontSet, waitForStylesheets: async () => false })
    await ensureFontLoaded('Caveat', 'normal', { fontSet, waitForStylesheets: async () => false })
    await ensureFontLoaded('Caveat', 'normal', { fontSet, waitForStylesheets: async () => false })
    await ensureFontLoaded('Caveat', 'normal', { fontSet, waitForStylesheets: async () => false })

    assert.equal(attempts, 4)
  })

  test('waits for pending stylesheets and retries once when an early load returns empty', async ({
    assert,
  }) => {
    let attempts = 0
    let waitedForStylesheets = 0
    const fontSet = {
      load: async () => {
        attempts += 1
        return attempts === 1 ? [] : [{}]
      },
    }

    await ensureFontLoaded('Syne', 'normal', {
      fontSet,
      waitForStylesheets: async () => {
        waitedForStylesheets += 1
        return true
      },
    })

    // Second call uses the now-cached successful entry without loading again.
    await ensureFontLoaded('Syne', 'normal', {
      fontSet,
      waitForStylesheets: async () => {
        waitedForStylesheets += 1
        return true
      },
    })

    assert.equal(waitedForStylesheets, 1)
    assert.equal(attempts, 2)
  })

  test('reloads a cached font when fontSet.check reports it is no longer loaded', async ({
    assert,
  }) => {
    let attempts = 0
    let loadedInDocument = true
    const fontSet = {
      load: async () => {
        attempts += 1
        loadedInDocument = true
        return [{}]
      },
      check: () => loadedInDocument,
    }

    await ensureFontLoaded('EB Garamond', 'normal', { fontSet })
    await ensureFontLoaded('EB Garamond', 'normal', { fontSet })
    assert.equal(attempts, 1)

    // Simulates navigating away from `/editor` and back after Inertia removed the `<link>`.
    loadedInDocument = false
    await ensureFontLoaded('EB Garamond', 'normal', { fontSet })
    assert.equal(attempts, 2)
  })

  test('resolves safely when a font load times out and allows a later retry', async ({
    assert,
  }) => {
    let attempts = 0
    const fontSet = {
      load: () => {
        attempts += 1
        if (attempts === 1) {
          return new Promise<ReadonlyArray<unknown>>(() => {})
        }
        return Promise.resolve([{}])
      },
    }

    await ensureFontLoaded('Bangers', 'normal', {
      fontSet,
      timeoutMs: 0,
      waitForStylesheets: async () => false,
    })
    await ensureFontLoaded('Bangers', 'normal', {
      fontSet,
      waitForStylesheets: async () => false,
    })
    await ensureFontLoaded('Bangers', 'normal', {
      fontSet,
      waitForStylesheets: async () => false,
    })

    assert.equal(attempts, 2)
  })

  test('passes non-ASCII text samples when loading unicode-range font subsets', async ({
    assert,
  }) => {
    const requested: Array<[string, string | undefined]> = []
    const fontSet = {
      load: async (descriptor: string, text?: string) => {
        requested.push([descriptor, text])
        return [{}]
      },
    }

    const elements: ZineElementDraft[] = [
      {
        type: 'rect',
        x: 0,
        y: 0,
        width: 100,
        height: 100,
        rotation: 0,
        opacity: 1,
        fill: NO_PAINT,
        stroke: '#0b0a09',
        strokeWidth: 4,
      },
      {
        type: 'text',
        text: 'System font',
        x: 0,
        y: 0,
        width: 200,
        height: 40,
        rotation: 0,
        opacity: 1,
        fontFamily: 'Georgia',
        fontSize: 32,
        fontStyle: 'normal',
        fill: '#0b0a09',
        align: 'left',
        lineHeight: 1.2,
      },
      {
        type: 'text',
        text: 'Display title',
        x: 0,
        y: 0,
        width: 200,
        height: 40,
        rotation: 0,
        opacity: 1,
        fontFamily: 'Anton',
        fontSize: 48,
        fontStyle: 'normal',
        fill: '#0b0a09',
        align: 'center',
        lineHeight: 1.1,
      },
      {
        type: 'text',
        text: 'Duplicate display title',
        x: 0,
        y: 50,
        width: 200,
        height: 40,
        rotation: 0,
        opacity: 1,
        fontFamily: 'Anton',
        fontSize: 36,
        fontStyle: 'normal',
        fill: '#0b0a09',
        align: 'center',
        lineHeight: 1.1,
      },
      {
        type: 'text',
        text: 'Cześć Привет',
        x: 0,
        y: 100,
        width: 200,
        height: 40,
        rotation: 0,
        opacity: 1,
        fontFamily: 'IBM Plex Mono',
        fontSize: 24,
        fontStyle: 'bold',
        fill: '#0b0a09',
        align: 'left',
        lineHeight: 1.3,
      },
    ]

    assert.equal(getNonAsciiSignature('Hello 123'), '')
    assert.equal(getNonAsciiSignature('ćśść'), 'ćś')

    await ensureZineFontsLoaded(elements, { fontSet })

    assert.deepEqual(requested, [
      ['400 16px "Anton"', undefined],
      ['700 16px "IBM Plex Mono"', ' ćśПвеирт'],
    ])
  })

  test('ensureFontStylesheet inserts before local stylesheets, deduplicates, and removes failed links for retry', ({
    assert,
  }) => {
    // SSR no-op when document is absent.
    assert.doesNotThrow(() => ensureFontStylesheet(EDITOR_FONTS_STYLESHEET_HREF, 'editor'))

    type FakeLink = {
      tag: string
      rel: string
      href: string
      dataset: Record<string, string>
      listeners: Record<string, Array<() => void>>
      addEventListener: (type: string, cb: () => void) => void
      remove: () => void
    }

    const existingSheet: FakeLink = {
      tag: 'link',
      rel: 'stylesheet',
      href: '/assets/app.css',
      dataset: {},
      listeners: {},
      addEventListener: () => {},
      remove: () => {},
    }
    const children: FakeLink[] = [existingSheet]

    const fakeDocument = {
      createElement: (tag: string): FakeLink => {
        const node: FakeLink = {
          tag,
          rel: '',
          href: '',
          dataset: {},
          listeners: {},
          addEventListener: (type, cb) => {
            node.listeners[type] ??= []
            node.listeners[type].push(cb)
          },
          remove: () => {
            const index = children.indexOf(node)
            if (index !== -1) {
              children.splice(index, 1)
            }
          },
        }
        return node
      },
      head: {
        querySelector: (selector: string) => {
          const keyMatch = selector.match(/^link\[data-zine-fonts="([^"]+)"\]$/)
          if (keyMatch) {
            return children.find((node) => node.dataset.zineFonts === keyMatch[1]) ?? null
          }
          if (selector === 'link[rel="stylesheet"], style') {
            return children.find((node) => node.rel === 'stylesheet') ?? null
          }
          return null
        },
        insertBefore: (node: FakeLink, reference: FakeLink | null) => {
          if (!reference) {
            children.push(node)
            return node
          }
          const index = children.indexOf(reference)
          if (index === -1) {
            children.push(node)
            return node
          }
          children.splice(index, 0, node)
          return node
        },
      },
    }

    const previousDocument = globalThis.document
    Object.defineProperty(globalThis, 'document', {
      value: fakeDocument,
      configurable: true,
      writable: true,
    })

    try {
      ensureFontStylesheet(EDITOR_FONTS_STYLESHEET_HREF, 'editor')
      ensureFontStylesheet(EDITOR_FONTS_STYLESHEET_HREF, 'editor')

      assert.equal(children.length, 2)
      assert.equal(children[0].dataset.zineFonts, 'editor')
      assert.equal(children[0].href, EDITOR_FONTS_STYLESHEET_HREF)
      assert.equal(children[1], existingSheet)

      // Simulate a failed load (e.g. offline PWA): the dead link is removed so later retries work.
      for (const listener of children[0].listeners.error ?? []) {
        listener()
      }
      assert.deepEqual(children, [existingSheet])

      ensureFontStylesheet(EDITOR_FONTS_STYLESHEET_HREF, 'editor')
      assert.equal(children.length, 2)
      assert.equal(children[0].dataset.zineFonts, 'editor')
    } finally {
      Object.defineProperty(globalThis, 'document', {
        value: previousDocument,
        configurable: true,
        writable: true,
      })
    }
  })
})
