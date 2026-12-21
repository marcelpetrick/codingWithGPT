import { test } from '@japa/runner'
import { PAGE_COLOR_OPTIONS, PAGE_TEXTURES } from '../types/zine.js'
import {
  PAPER_COLOR_NAMES,
  clearPageTextureCache,
  getPageTextureCanvas,
  getPageTextureDataUrl,
  isDarkBackgroundColor,
  pageTextureRectConfig,
  parseHex,
} from '../utils/page_background.js'
import { PAGE_H, PAGE_W } from '../utils/zine_layout.js'
import { loadLocalePageBackground } from './helpers.js'

const DEFAULT_LOCALE = loadLocalePageBackground().find(({ localeName }) => localeName === 'es')!

function createStubCanvasDocument() {
  const createdCanvases: Array<{
    width: number
    height: number
    imageDataBytes: Uint8ClampedArray | null
    drawCalls: number
    dataUrlCalls: number
  }> = []

  const doc = {
    createElement(tag: string) {
      if (tag !== 'canvas') throw new Error(`Unexpected tag: ${tag}`)

      const record = {
        width: 0,
        height: 0,
        imageDataBytes: null as Uint8ClampedArray | null,
        drawCalls: 0,
        dataUrlCalls: 0,
        toDataURL(mimeType = 'image/png') {
          record.dataUrlCalls += 1
          return `data:${mimeType};base64,stub-${createdCanvases.length}-${record.dataUrlCalls}`
        },
        getContext(kind: string) {
          if (kind !== '2d') return null
          return {
            fillStyle: '',
            strokeStyle: '',
            lineWidth: 1,
            lineCap: 'butt',
            createImageData(w: number, h: number) {
              return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }
            },
            putImageData(imageData: { data: Uint8ClampedArray }) {
              record.imageDataBytes = new Uint8ClampedArray(imageData.data)
              record.drawCalls += 1
            },
            beginPath() {},
            arc() {},
            fill() {
              record.drawCalls += 1
            },
            moveTo() {},
            quadraticCurveTo() {},
            stroke() {
              record.drawCalls += 1
            },
          }
        },
      }

      createdCanvases.push(record)
      return record
    },
  }

  return { doc, createdCanvases }
}

test.group('pageBackground', (group) => {
  group.each.teardown(() => {
    clearPageTextureCache()
  })

  test('parses 3- and 6-digit hex strings', ({ assert }) => {
    assert.equal(parseHex('#ABC'), '#aabbcc')
    assert.equal(parseHex('f09'), '#ff0099')
    assert.equal(parseHex(' #141210 '), '#141210')
    assert.isNull(parseHex('transparent'))
    assert.isNull(parseHex('#12345'))
  })

  test('classifies "{hex}" dark background luminance as {expected}')
    .with([
      { hex: '#141210', expected: true },
      { hex: '#fff', expected: false },
      { hex: '#2f5bea', expected: true },
      { hex: '#d25a36', expected: false },
      { hex: 'not-a-color', expected: false },
    ])
    .run(({ assert }, { hex, expected }) => {
      assert.equal(isDarkBackgroundColor(hex), expected)
    })

  test('stays SSR-safe when document is absent', ({ assert }) => {
    assert.isUndefined(globalThis.document)
    assert.isNull(getPageTextureCanvas('paper-grain'))
    assert.isNull(getPageTextureDataUrl('paper-grain'))
    assert.isNull(pageTextureRectConfig({ backgroundColor: '#f4f0e8', texture: 'paper-grain' }))
  })

  test('draws deterministic tiled canvases, caches per texture, and builds Konva pattern config', ({
    assert,
  }) => {
    const originalDocument = globalThis.document
    const { doc, createdCanvases } = createStubCanvasDocument()

    try {
      Object.defineProperty(globalThis, 'document', {
        value: doc,
        configurable: true,
        writable: true,
      })

      assert.isNull(getPageTextureCanvas('none'))
      assert.isNull(pageTextureRectConfig({ backgroundColor: '#ffffff', texture: 'none' }))

      const drawnTextures = PAGE_TEXTURES.filter((texture) => texture !== 'none')

      for (const texture of drawnTextures) {
        const first = getPageTextureCanvas(texture)
        const second = getPageTextureCanvas(texture)

        assert.isNotNull(first)
        assert.strictEqual(first, second, `${texture}: expected cached canvas instance`)
        assert.equal(first!.width, 256)
        assert.equal(first!.height, 256)

        const config = pageTextureRectConfig({ backgroundColor: '#f4f0e8', texture })
        assert.isNotNull(config)
        assert.equal(config!.width, PAGE_W)
        assert.equal(config!.height, PAGE_H)
        assert.equal(config!.fillPatternRepeat, 'repeat')
        assert.strictEqual(config!.fillPatternImage as unknown, first)
        assert.isFalse(config!.listening)
      }

      assert.equal(createdCanvases.length, drawnTextures.length)
      for (const record of createdCanvases) {
        assert.isNotNull(record.imageDataBytes)
        assert.isTrue(record.imageDataBytes!.some((byte) => byte > 0))
        assert.isAbove(record.drawCalls, 1)
      }

      // Clearing cache redraws the exact same deterministic bytes for the same texture.
      const firstGrainBytes = createdCanvases[0]!.imageDataBytes!
      clearPageTextureCache()
      const regenerated = getPageTextureCanvas('paper-grain')
      assert.isNotNull(regenerated)
      assert.equal(createdCanvases.length, drawnTextures.length + 1)
      assert.deepEqual(createdCanvases[createdCanvases.length - 1]!.imageDataBytes, firstGrainBytes)
    } finally {
      Object.defineProperty(globalThis, 'document', {
        value: originalDocument,
        configurable: true,
        writable: true,
      })
    }
  })

  test('releases the allocated canvas when 2D context is unavailable', ({ assert }) => {
    const originalDocument = globalThis.document
    const createdCanvases: Array<{ width: number; height: number }> = []

    const doc = {
      createElement(tag: string) {
        if (tag !== 'canvas') throw new Error(`Unexpected tag: ${tag}`)
        const record = {
          width: 0,
          height: 0,
          getContext() {
            return null
          },
        }
        createdCanvases.push(record)
        return record
      },
    }

    try {
      Object.defineProperty(globalThis, 'document', {
        value: doc,
        configurable: true,
        writable: true,
      })

      assert.isNull(getPageTextureCanvas('paper-grain'))
      assert.lengthOf(createdCanvases, 1)
      assert.equal(createdCanvases[0]!.width, 0)
      assert.equal(createdCanvases[0]!.height, 0)
    } finally {
      Object.defineProperty(globalThis, 'document', {
        value: originalDocument,
        configurable: true,
        writable: true,
      })
    }
  })

  test('resolves every texture name and paper color name in the default locale', ({ assert }) => {
    const { localeName, pageBackground } = DEFAULT_LOCALE

    for (const texture of PAGE_TEXTURES) {
      const label = pageBackground.textures[texture]
      assert.isString(label, `${localeName}: missing texture label for "${texture}"`)
      assert.isAbove(label.trim().length, 0)
    }

    for (const color of PAGE_COLOR_OPTIONS) {
      const key = PAPER_COLOR_NAMES[color]
      const label = pageBackground.colors[key]
      assert.isString(label, `${localeName}: missing paper color label for "${color}" (${key})`)
      assert.isAbove(label.trim().length, 0)
    }
  })
})
