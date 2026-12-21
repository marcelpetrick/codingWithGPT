import { test } from '@japa/runner'
import type { ZineElement } from '../types/zine.js'
import {
  rewriteCloudAssetUrl,
  rewriteElementsImageSrcs,
  rewriteSyncedAssetUrls,
} from '../utils/cloud_asset_urls.js'

const SHA_A = 'a'.repeat(64)
const SHA_B = 'b'.repeat(64)

test.group('cloudAssetUrls', () => {
  test('rewrites draft asset URLs from any earlier zine ID to the target zine ID', ({ assert }) => {
    assert.equal(rewriteCloudAssetUrl(`/zines/10/assets/${SHA_A}`, 42), `/zines/42/assets/${SHA_A}`)
    assert.equal(rewriteCloudAssetUrl(`/zines/10/assets/${SHA_A}`, 43), `/zines/43/assets/${SHA_A}`)
  })

  test('leaves same-ID, malformed, and non-draft asset URLs unchanged', ({ assert }) => {
    assert.equal(rewriteCloudAssetUrl(`/zines/10/assets/${SHA_A}`, 10), `/zines/10/assets/${SHA_A}`)
    assert.equal(
      rewriteCloudAssetUrl(`/zines/abc/assets/${SHA_A}`, 42),
      `/zines/abc/assets/${SHA_A}`
    )
    assert.equal(
      rewriteCloudAssetUrl('blob:http://localhost/abc-123', 42),
      'blob:http://localhost/abc-123'
    )
    assert.equal(
      rewriteCloudAssetUrl('data:image/png;base64,AAAA', 42),
      'data:image/png;base64,AAAA'
    )
    assert.equal(
      rewriteCloudAssetUrl(`/z/public123/assets/${SHA_A}`, 42),
      `/z/public123/assets/${SHA_A}`
    )
    assert.equal(rewriteCloudAssetUrl('/zines/10/assets/', 42), '/zines/10/assets/')
    assert.equal(
      rewriteCloudAssetUrl(`/zines/10/assets/${SHA_A}/extra`, 42),
      `/zines/10/assets/${SHA_A}/extra`
    )
    assert.equal(
      rewriteCloudAssetUrl(`/zines/10/assets/${SHA_A}?v=1`, 42),
      `/zines/10/assets/${SHA_A}?v=1`
    )
  })

  test('rewrites only asset IDs included in allowedAssetIds when provided', ({ assert }) => {
    const allowed = new Set([SHA_A])

    assert.equal(
      rewriteCloudAssetUrl(`/zines/10/assets/${SHA_A}`, 42, allowed),
      `/zines/42/assets/${SHA_A}`
    )
    assert.equal(
      rewriteCloudAssetUrl(`/zines/10/assets/${SHA_B}`, 42, allowed),
      `/zines/10/assets/${SHA_B}`
    )
  })

  test('rewrites image elements and fillable shape fillImages without replacing the elements map', ({
    assert,
  }) => {
    const elements: Record<string, ZineElement> = {
      img: {
        id: 'img',
        type: 'image',
        pageId: 'front-cover',
        src: `/zines/10/assets/${SHA_A}`,
        naturalWidth: 100,
        naturalHeight: 100,
        x: 0,
        y: 0,
        width: 100,
        height: 100,
        rotation: 0,
        opacity: 1,
      },
      rect: {
        id: 'rect',
        type: 'rect',
        pageId: 'p1',
        fill: 'transparent',
        fillImage: {
          src: `/zines/10/assets/${SHA_B}`,
          naturalWidth: 200,
          naturalHeight: 100,
        },
        stroke: '#0b0a09',
        strokeWidth: 4,
        x: 10,
        y: 20,
        width: 200,
        height: 100,
        rotation: 0,
        opacity: 1,
      },
      circle: {
        id: 'circle',
        type: 'circle',
        pageId: 'p2',
        fill: 'transparent',
        fillImage: {
          src: 'blob:http://localhost/local-img',
          naturalWidth: 50,
          naturalHeight: 50,
        },
        stroke: '#0b0a09',
        strokeWidth: 2,
        x: 0,
        y: 0,
        width: 50,
        height: 50,
        rotation: 0,
        opacity: 1,
      },
      text: {
        id: 'text',
        type: 'text',
        pageId: 'front-cover',
        text: 'Hello',
        fontFamily: 'Anton',
        fontSize: 48,
        fontStyle: 'normal',
        fill: '#0b0a09',
        align: 'left',
        lineHeight: 1.2,
        x: 0,
        y: 0,
        width: 200,
        height: 80,
        rotation: 0,
        opacity: 1,
      },
    }

    const originalCircle = elements.circle
    const originalText = elements.text
    const replaced = rewriteElementsImageSrcs(elements, (src) => rewriteCloudAssetUrl(src, 42))

    assert.deepEqual([...replaced].sort(), [
      `/zines/10/assets/${SHA_A}`,
      `/zines/10/assets/${SHA_B}`,
    ])
    assert.equal(elements.img.type === 'image' && elements.img.src, `/zines/42/assets/${SHA_A}`)
    assert.equal(
      elements.rect.type === 'rect' && elements.rect.fillImage?.src,
      `/zines/42/assets/${SHA_B}`
    )
    assert.strictEqual(elements.circle, originalCircle)
    assert.strictEqual(elements.text, originalText)
  })

  test('rewrites matching keys in syncedSrcToAsset while preserving other entries', ({
    assert,
  }) => {
    const infoA = { sha256: SHA_A }
    const infoBlob = { sha256: SHA_B }
    const synced = new Map([
      [`/zines/10/assets/${SHA_A}`, infoA],
      ['blob:http://localhost/local', infoBlob],
    ])

    const changed = rewriteSyncedAssetUrls(synced, (src) => rewriteCloudAssetUrl(src, 42))

    assert.isTrue(changed)
    assert.isFalse(synced.has(`/zines/10/assets/${SHA_A}`))
    assert.strictEqual(synced.get(`/zines/42/assets/${SHA_A}`), infoA)
    assert.strictEqual(synced.get('blob:http://localhost/local'), infoBlob)
  })
})
