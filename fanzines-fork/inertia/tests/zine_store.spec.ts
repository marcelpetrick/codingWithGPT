import { test } from '@japa/runner'
import { useZineStore } from '../composables/use_zine_store.js'

type ImageDims = { naturalWidth: number; naturalHeight: number }

test.group('useZineStore image import', (group) => {
  const originalWindow = globalThis.window
  const originalImage = globalThis.Image
  const originalCreateObjectUrl = URL.createObjectURL
  const originalRevokeObjectUrl = URL.revokeObjectURL

  let dimsByBlob: WeakMap<Blob, ImageDims>
  let dimsByUrl: Map<string, ImageDims>
  let activeObjectUrls: Set<string>
  let urlCounter = 0

  function createImageFile(name: string, type: string, dims: ImageDims) {
    const file = new File(['<svg xmlns="http://www.w3.org/2000/svg"></svg>'], name, { type })
    dimsByBlob.set(file, dims)
    return file
  }

  group.each.setup(() => {
    dimsByBlob = new WeakMap()
    dimsByUrl = new Map()
    activeObjectUrls = new Set()
    urlCounter = 0

    Object.defineProperty(globalThis, 'window', {
      value: {},
      configurable: true,
      writable: true,
    })

    URL.createObjectURL = (blob: Blob | MediaSource) => {
      const url = `blob:zine-test-${++urlCounter}`
      activeObjectUrls.add(url)
      if (blob instanceof Blob) {
        const dims = dimsByBlob.get(blob)
        if (dims) dimsByUrl.set(url, dims)
      }
      return url
    }

    URL.revokeObjectURL = (url: string) => {
      activeObjectUrls.delete(url)
      dimsByUrl.delete(url)
    }

    class FakeImage {
      naturalWidth = 0
      naturalHeight = 0
      onload: (() => void) | null = null
      onerror: (() => void) | null = null
      #src = ''

      get src() {
        return this.#src
      }

      set src(value: string) {
        this.#src = value
        const dims = dimsByUrl.get(value)
        queueMicrotask(() => {
          if (!dims) {
            this.onerror?.()
            return
          }
          this.naturalWidth = dims.naturalWidth
          this.naturalHeight = dims.naturalHeight
          this.onload?.()
        })
      }
    }

    Object.defineProperty(globalThis, 'Image', {
      value: FakeImage,
      configurable: true,
      writable: true,
    })

    const { resetZine } = useZineStore()
    resetZine()

    return () => {
      resetZine()
      URL.createObjectURL = originalCreateObjectUrl
      URL.revokeObjectURL = originalRevokeObjectUrl
      Object.defineProperty(globalThis, 'Image', {
        value: originalImage,
        configurable: true,
        writable: true,
      })
      Object.defineProperty(globalThis, 'window', {
        value: originalWindow,
        configurable: true,
        writable: true,
      })
    }
  })

  test('rejects images with {label} without mutating zine state')
    .with([
      { label: '0x0 dimensions', dims: { naturalWidth: 0, naturalHeight: 0 } },
      { label: 'zero width', dims: { naturalWidth: 0, naturalHeight: 300 } },
      { label: 'zero height', dims: { naturalWidth: 400, naturalHeight: 0 } },
      { label: 'negative dimensions', dims: { naturalWidth: -10, naturalHeight: 100 } },
    ])
    .run(async ({ assert }, { dims }) => {
      const store = useZineStore()
      const svg = createImageFile('empty.svg', 'image/svg+xml', dims)

      const inserted = await store.addImageElement(svg, 'front-cover')

      assert.isFalse(inserted)
      assert.deepEqual(store.state.value.elements, {})
      assert.deepEqual(store.state.value.pageElementIds['front-cover'], [])
      assert.isNull(store.state.value.selectedElementId)
      assert.equal(store.state.value.selectedPageId, 'front-cover')
      assert.isEmpty([...activeObjectUrls])
    })

  test('skips a zero-dimension SVG in a batch and imports following valid images on the starting page', async ({
    assert,
  }) => {
    const store = useZineStore()
    const zeroSvg = createImageFile('no-size.svg', 'image/svg+xml', {
      naturalWidth: 0,
      naturalHeight: 0,
    })
    const validPng = createImageFile('photo.png', 'image/png', {
      naturalWidth: 600,
      naturalHeight: 400,
    })

    const result = await store.addImageElements([zeroSvg, validPng], 'p1')

    assert.equal(result.importedCount, 1)
    assert.deepEqual(result.skippedFiles, [{ fileName: 'no-size.svg', reason: 'load-error' }])
    assert.lengthOf(store.state.value.pageElementIds['p1'], 1)
    assert.lengthOf(store.state.value.pageElementIds['p2'], 0)
    assert.equal(store.state.value.selectedPageId, 'p1')

    const inserted = store.state.value.elements[store.state.value.pageElementIds['p1'][0]]
    assert.equal(inserted.type, 'image')
    if (inserted.type === 'image') {
      assert.equal(inserted.fileName, 'photo.png')
      assert.equal(inserted.naturalWidth, 600)
      assert.equal(inserted.naturalHeight, 400)
      assert.deepEqual([...activeObjectUrls], [inserted.src])
    }
  })

  test('rejects a zero-dimension shape image fill without mutating the shape', async ({
    assert,
  }) => {
    const store = useZineStore()
    const shapeId = store.addShapeElement('rect')
    const before = store.captureSnapshot().elements[shapeId]
    const zeroSvg = createImageFile('empty.svg', 'image/svg+xml', {
      naturalWidth: 0,
      naturalHeight: 0,
    })

    const result = await store.setShapeImageFill(shapeId, zeroSvg)

    assert.deepEqual(result, { ok: false, reason: 'load-error' })
    assert.deepEqual(store.state.value.elements[shapeId], before)
    assert.isEmpty([...activeObjectUrls])
  })

  test('preserves an existing shape image fill when a replacement image has zero dimensions', async ({
    assert,
  }) => {
    const store = useZineStore()
    const shapeId = store.addShapeElement('circle')
    const validPng = createImageFile('cover.png', 'image/png', {
      naturalWidth: 500,
      naturalHeight: 500,
    })
    const initial = await store.setShapeImageFill(shapeId, validPng)
    assert.isTrue(initial.ok)

    const before = store.captureSnapshot().elements[shapeId]
    const urlsBefore = [...activeObjectUrls]
    const zeroSvg = createImageFile('broken.svg', 'image/svg+xml', {
      naturalWidth: 0,
      naturalHeight: 200,
    })

    const result = await store.setShapeImageFill(shapeId, zeroSvg)

    assert.deepEqual(result, { ok: false, reason: 'load-error' })
    assert.deepEqual(store.state.value.elements[shapeId], before)
    assert.deepEqual([...activeObjectUrls], urlsBefore)
  })
})
