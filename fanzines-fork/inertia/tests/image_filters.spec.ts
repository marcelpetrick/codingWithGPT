import { test } from '@japa/runner'
import { IMAGE_FILTERS, RISOGRAPH_COLORS } from '../types/zine.js'
import {
  RISOGRAPH_COLOR_NAMES,
  applyImagePixelFilter,
  clearFilteredImages,
  forgetFilteredImages,
  getFilteredImageSource,
} from '../utils/image_filters.js'
import { clearCachedHtmlImages, forgetCachedHtmlImage } from '../utils/zine_image_cache.js'
import { loadLocaleImageFilters } from './helpers.js'

const DEFAULT_LOCALE = loadLocaleImageFilters().find(({ localeName }) => localeName === 'es')!

function createSolidBuffer(
  width: number,
  height: number,
  rgba: readonly [number, number, number, number]
): Uint8ClampedArray {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let i = 0; i < data.length; i += 4) {
    data[i] = rgba[0]
    data[i + 1] = rgba[1]
    data[i + 2] = rgba[2]
    data[i + 3] = rgba[3]
  }
  return data
}

function createStubFilterDocument(fillRgba: readonly [number, number, number, number]) {
  const createdCanvases: Array<{
    width: number
    height: number
    drawImageCalls: number
    outputPixels: Uint8ClampedArray | null
  }> = []

  const doc = {
    createElement(tag: string) {
      if (tag !== 'canvas') throw new Error(`Unexpected tag: ${tag}`)

      const record = {
        width: 0,
        height: 0,
        drawImageCalls: 0,
        outputPixels: null as Uint8ClampedArray | null,
        getContext(kind: string) {
          if (kind !== '2d') return null
          return {
            drawImage() {
              record.drawImageCalls += 1
            },
            createImageData(w: number, h: number) {
              return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }
            },
            getImageData(_x: number, _y: number, w: number, h: number) {
              return { width: w, height: h, data: createSolidBuffer(w, h, fillRgba) }
            },
            putImageData(imageData: { data: Uint8ClampedArray }) {
              record.outputPixels = new Uint8ClampedArray(imageData.data)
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

function createFakeImage(naturalWidth: number, naturalHeight: number): HTMLImageElement {
  return {
    naturalWidth,
    naturalHeight,
    width: naturalWidth,
    height: naturalHeight,
  } as HTMLImageElement
}

test.group('imageFilters', (group) => {
  group.each.setup(() => () => {
    clearFilteredImages()
  })

  test('applies Rec.709 luminance grayscale for bw while preserving alpha', ({ assert }) => {
    const pixels = new Uint8ClampedArray([
      255,
      0,
      0,
      255, // pure red -> lum 54
      0,
      255,
      0,
      128, // pure green -> lum 182
      0,
      0,
      255,
      0, // pure blue -> lum 18
    ])

    applyImagePixelFilter(pixels, 3, 1, 'bw')

    assert.deepEqual(Array.from(pixels.slice(0, 4)), [54, 54, 54, 255])
    assert.deepEqual(Array.from(pixels.slice(4, 8)), [182, 182, 182, 128])
    assert.deepEqual(Array.from(pixels.slice(8, 12)), [18, 18, 18, 0])
  })

  test('pushes shadows to ink and highlights to white for high-contrast while preserving alpha', ({
    assert,
  }) => {
    const pixels = new Uint8ClampedArray([
      30,
      30,
      30,
      255, // dark shadow -> #0b0a09
      230,
      230,
      230,
      90, // bright highlight -> #ffffff
      128,
      128,
      128,
      200, // midtone stays between ink and paper
    ])

    applyImagePixelFilter(pixels, 3, 1, 'high-contrast')

    assert.deepEqual(Array.from(pixels.slice(0, 4)), [11, 10, 9, 255])
    assert.deepEqual(Array.from(pixels.slice(4, 8)), [255, 255, 255, 90])
    assert.isAtLeast(pixels[8], 11)
    assert.isAtMost(pixels[8], 255)
    assert.equal(pixels[11], 200)
  })

  test('renders deterministic 45-degree halftone dots in ink on white while preserving alpha', ({
    assert,
  }) => {
    const first = createSolidBuffer(24, 24, [128, 128, 128, 175])
    const second = createSolidBuffer(24, 24, [128, 128, 128, 175])

    applyImagePixelFilter(first, 24, 24, 'halftone')
    applyImagePixelFilter(second, 24, 24, 'halftone')

    assert.deepEqual(first, second)

    let hasInkDot = false
    let hasPaperHighlight = false

    for (let i = 0; i < first.length; i += 4) {
      assert.equal(first[i + 3], 175)
      if (first[i] <= 20 && first[i + 1] <= 20 && first[i + 2] <= 20) hasInkDot = true
      if (first[i] >= 245 && first[i + 1] >= 245 && first[i + 2] >= 245) hasPaperHighlight = true
    }

    assert.isTrue(hasInkDot)
    assert.isTrue(hasPaperHighlight)

    const pureWhite = createSolidBuffer(8, 8, [255, 255, 255, 255])
    applyImagePixelFilter(pureWhite, 8, 8, 'halftone')
    assert.deepEqual(Array.from(pureWhite.slice(0, 4)), [255, 255, 255, 255])

    const pureBlack = createSolidBuffer(8, 8, [0, 0, 0, 255])
    applyImagePixelFilter(pureBlack, 8, 8, 'halftone')
    assert.deepEqual(Array.from(pureBlack.slice(0, 4)), [11, 10, 9, 255])
  })

  test('renders deterministic risograph screen tinted with default or custom ink while preserving alpha', ({
    assert,
  }) => {
    const blueA = createSolidBuffer(24, 24, [90, 90, 90, 210])
    const blueB = createSolidBuffer(24, 24, [90, 90, 90, 210])
    const red = createSolidBuffer(24, 24, [90, 90, 90, 210])

    applyImagePixelFilter(blueA, 24, 24, 'risograph', '#1f57c3')
    applyImagePixelFilter(blueB, 24, 24, 'risograph', '#1f57c3')
    applyImagePixelFilter(red, 24, 24, 'risograph')

    assert.deepEqual(blueA, blueB)
    assert.notDeepEqual(blueA, red)

    let hasBlueInk = false
    let hasRedInk = false

    for (let i = 0; i < blueA.length; i += 4) {
      assert.equal(blueA[i + 3], 210)
      assert.equal(red[i + 3], 210)
      if (blueA[i + 2] > blueA[i] + 40) hasBlueInk = true
      if (red[i] > red[i + 2] + 40) hasRedInk = true
    }

    assert.isTrue(hasBlueInk)
    assert.isTrue(hasRedInk)
  })

  test('stays SSR-safe when document is absent', ({ assert }) => {
    assert.isUndefined(globalThis.document)
    const image = createFakeImage(400, 300)
    assert.strictEqual(getFilteredImageSource(image, 'blob:ssr', 'bw'), image)
  })

  test('caches filtered canvases, caps long edge at 1600px, and evicts per source or globally', ({
    assert,
  }) => {
    const originalDocument = globalThis.document
    const { doc, createdCanvases } = createStubFilterDocument([100, 120, 140, 255])

    try {
      Object.defineProperty(globalThis, 'document', {
        value: doc,
        configurable: true,
        writable: true,
      })

      const largeImage = createFakeImage(3200, 1600)
      const secondImage = createFakeImage(400, 300)

      assert.strictEqual(getFilteredImageSource(largeImage, 'blob:a', 'none'), largeImage)
      assert.strictEqual(getFilteredImageSource(largeImage, 'blob:a'), largeImage)
      assert.equal(createdCanvases.length, 0)

      const bwFirst = getFilteredImageSource(largeImage, 'blob:a', 'bw')
      const bwSecond = getFilteredImageSource(largeImage, 'blob:a', 'bw', '#1f57c3')
      assert.strictEqual(bwFirst, bwSecond)
      assert.equal(createdCanvases.length, 1)
      assert.equal(createdCanvases[0]!.width, 1600)
      assert.equal(createdCanvases[0]!.height, 800)
      assert.isNotNull(createdCanvases[0]!.outputPixels)

      const risoRed = getFilteredImageSource(largeImage, 'blob:a', 'risograph')
      const risoBlue = getFilteredImageSource(largeImage, 'blob:a', 'risograph', '#1f57c3')
      assert.notStrictEqual(risoRed, risoBlue)
      // Re-tinting reuses the cached risograph coverage mask without re-drawing the source image,
      // and releases the temporary mask-sampling canvas after reading its pixels.
      const risoDrawCalls = createdCanvases
        .slice(1)
        .reduce((total, canvas) => total + canvas.drawImageCalls, 0)
      assert.equal(risoDrawCalls, 1)
      assert.equal(createdCanvases[1]!.width, 0)
      assert.equal(createdCanvases[1]!.height, 0)
      assert.equal((risoRed as HTMLCanvasElement).width, 1600)
      assert.equal((risoRed as HTMLCanvasElement).height, 800)
      assert.equal((risoBlue as HTMLCanvasElement).width, 1600)
      assert.equal((risoBlue as HTMLCanvasElement).height, 800)

      const otherCanvas = getFilteredImageSource(secondImage, 'blob:b', 'halftone')

      // Evicting blob:a via forgetFilteredImages regenerates blob:a while keeping blob:b cached.
      forgetFilteredImages('blob:a')
      assert.strictEqual(getFilteredImageSource(secondImage, 'blob:b', 'halftone'), otherCanvas)
      const bwAfterForget = getFilteredImageSource(largeImage, 'blob:a', 'bw')
      assert.notStrictEqual(bwAfterForget, bwFirst)

      // Image cache eviction helpers also evict filtered canvases.
      forgetCachedHtmlImage('blob:a')
      assert.notStrictEqual(getFilteredImageSource(largeImage, 'blob:a', 'bw'), bwAfterForget)

      clearCachedHtmlImages()
      assert.notStrictEqual(getFilteredImageSource(secondImage, 'blob:b', 'halftone'), otherCanvas)
    } finally {
      Object.defineProperty(globalThis, 'document', {
        value: originalDocument,
        configurable: true,
        writable: true,
      })
    }
  })

  test('enforces the 16-entry LRU cache cap and keeps risograph tint changes in one slot per source', ({
    assert,
  }) => {
    const originalDocument = globalThis.document
    const { doc } = createStubFilterDocument([80, 90, 100, 255])

    try {
      Object.defineProperty(globalThis, 'document', {
        value: doc,
        configurable: true,
        writable: true,
      })

      const image = createFakeImage(120, 90)
      const entries: Array<HTMLImageElement | HTMLCanvasElement> = []

      for (let index = 0; index < 16; index++) {
        entries.push(getFilteredImageSource(image, `blob:img-${index}`, 'bw'))
      }

      // Touch entry 0 so entry 1 becomes least-recently-used.
      assert.strictEqual(getFilteredImageSource(image, 'blob:img-0', 'bw'), entries[0])

      // Adding entry 16 evicts entry 1 while keeping entry 0 cached.
      getFilteredImageSource(image, 'blob:img-16', 'bw')
      assert.strictEqual(getFilteredImageSource(image, 'blob:img-0', 'bw'), entries[0])
      assert.notStrictEqual(getFilteredImageSource(image, 'blob:img-1', 'bw'), entries[1])

      // Scrubbing many Risograph colors on one source reuses its single slot and does not evict others.
      const preserved = getFilteredImageSource(image, 'blob:img-5', 'bw')
      for (let step = 0; step < 24; step++) {
        const hex = `#${step.toString(16).padStart(2, '0')}4488`
        getFilteredImageSource(image, 'blob:riso-scrub', 'risograph', hex)
      }
      assert.strictEqual(getFilteredImageSource(image, 'blob:img-5', 'bw'), preserved)
    } finally {
      Object.defineProperty(globalThis, 'document', {
        value: originalDocument,
        configurable: true,
        writable: true,
      })
    }
  })

  test('releases temporary canvases when 2D context is unavailable or pixel reading throws', ({
    assert,
  }) => {
    const originalDocument = globalThis.document
    const createdCanvases: Array<{ width: number; height: number }> = []
    let mode: 'no-context' | 'throw-read' = 'no-context'

    const doc = {
      createElement(tag: string) {
        if (tag !== 'canvas') throw new Error(`Unexpected tag: ${tag}`)

        const record = {
          width: 0,
          height: 0,
          getContext() {
            if (mode === 'no-context') return null
            return {
              drawImage() {},
              getImageData() {
                throw new Error('Tainted canvas')
              },
            }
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

      const image = createFakeImage(400, 300)

      assert.strictEqual(getFilteredImageSource(image, 'blob:no-ctx', 'bw'), image)
      assert.strictEqual(getFilteredImageSource(image, 'blob:no-ctx', 'risograph'), image)

      mode = 'throw-read'
      assert.throws(() => getFilteredImageSource(image, 'blob:tainted', 'bw'), 'Tainted canvas')
      assert.throws(
        () => getFilteredImageSource(image, 'blob:tainted', 'risograph'),
        'Tainted canvas'
      )

      assert.lengthOf(createdCanvases, 4)
      for (const canvas of createdCanvases) {
        assert.equal(canvas.width, 0)
        assert.equal(canvas.height, 0)
      }
    } finally {
      Object.defineProperty(globalThis, 'document', {
        value: originalDocument,
        configurable: true,
        writable: true,
      })
    }
  })

  test('resolves every image filter label and risograph color label in the default locale', ({
    assert,
  }) => {
    const { localeName, imageFilters } = DEFAULT_LOCALE

    for (const filter of IMAGE_FILTERS) {
      const label = imageFilters.filters[filter]
      assert.isString(label, `${localeName}: missing filter label for "${filter}"`)
      assert.isAbove(label.trim().length, 0)
    }

    for (const color of RISOGRAPH_COLORS) {
      const key = RISOGRAPH_COLOR_NAMES[color]
      const label = imageFilters.risographColors[key]
      assert.isString(label, `${localeName}: missing risograph color label for "${color}" (${key})`)
      assert.isAbove(label.trim().length, 0)
    }
  })
})
