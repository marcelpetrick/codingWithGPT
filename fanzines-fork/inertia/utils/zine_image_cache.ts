import { rewriteSyncedAssetUrls, type SignedAssetSource } from './cloud_asset_urls.js'
import { clearFilteredImages, forgetFilteredImages } from './image_filters.js'
import { fetchWithoutTracing } from './zine_analytics_client.js'

const imageCache = new Map<string, Promise<HTMLImageElement>>()
// A removed photo can return via Undo while offline. Retain its original
// until the document closes, even when releasing the decoded pixels.
const originals = new Map<string, Promise<Blob | null>>()

// The document, undo history and save-as-copy logic always use stable app paths.
// Temporary links only live alongside the current document's decoded images.
const signedUrls = new Map<string, string>()

export function setSignedImageUrls(source: SignedAssetSource) {
  signedUrls.clear()
  for (const [hash, signed] of Object.entries(source.signedAssetUrls ?? {})) {
    const path = source.assetUrls[hash]
    if (path) signedUrls.set(path, signed)
  }
}

export function rewriteCachedImageUrls(transform: (src: string) => string) {
  // Save as new copy changes the owning draft path but keeps the same asset hashes.
  rewriteSyncedAssetUrls(signedUrls, transform)
  rewriteSyncedAssetUrls(imageCache, transform)
  rewriteSyncedAssetUrls(originals, transform)
}

export async function readZineImage(src: string, signal?: AbortSignal): Promise<Blob | null> {
  signal?.throwIfAborted()
  const original = originals.get(src)
  if (original) return original

  const signed = signedUrls.get(src)
  if (signed) {
    try {
      const response = await fetchWithoutTracing(signed, { credentials: 'same-origin', signal })
      if (response.ok) return await response.blob()
    } catch (error) {
      // Expired R2 URLs can fail CORS before the browser exposes the 403.
      if (signal?.aborted) throw error
    }
    if (signedUrls.get(src) === signed) signedUrls.delete(src)
  }
  const response = await fetchWithoutTracing(src, { credentials: 'same-origin', signal })
  return response.ok ? response.blob() : null
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    if (typeof window === 'undefined') {
      reject(new Error('Images can only be loaded in the browser.'))
      return
    }

    const image = new Image()
    let signed = signedUrls.get(src)
    // A stable app path can redirect to a fresh R2 link after expiry or Save as copy.
    if (signed || src.startsWith('/')) image.crossOrigin = 'anonymous'
    image.onload = () => resolve(image)
    image.onerror = () => {
      if (signed) {
        if (signedUrls.get(src) === signed) signedUrls.delete(src)
        signed = undefined
        image.src = src
        return
      }
      reject(new Error('An image of the zine could not be loaded.'))
    }
    image.src = signed ?? src
  })
}

async function loadDraftImage(blob: Blob | null) {
  if (!blob) throw new Error('An image of the zine could not be loaded.')
  const url = URL.createObjectURL(blob)
  try {
    return await loadImage(url)
  } finally {
    URL.revokeObjectURL(url)
  }
}

export function loadCachedHtmlImage(src: string): Promise<HTMLImageElement> {
  const cached = imageCache.get(src)
  if (cached) return cached

  // Share the original bytes with editable exports, even while the draft is loading.
  const original = src.startsWith('/zines/')
    ? (originals.get(src) ?? readZineImage(src))
    : undefined
  if (original) originals.set(src, original)
  const image = (original ? original.then(loadDraftImage) : loadImage(src)).catch((error) => {
    // The draft may have been copied while the request was in flight.
    for (const [key, entry] of imageCache) {
      if (entry !== image) continue
      imageCache.delete(key)
      originals.delete(key)
    }
    throw error
  })
  imageCache.set(src, image)
  return image
}

export function forgetCachedHtmlImage(src: string) {
  imageCache.delete(src)
  forgetFilteredImages(src)
}

export function clearCachedHtmlImages() {
  signedUrls.clear()
  originals.clear()
  imageCache.clear()
  clearFilteredImages()
}
