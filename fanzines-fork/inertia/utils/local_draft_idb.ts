import { isFillableShapeElement, type ZineSnapshot } from '~/types/zine'
import { canAccessDraft } from '~/utils/draft_session'
import { draftTransaction } from '~/utils/draft_transaction'

const DB_NAME = 'fanzines-local'
type StoredImage = { key: string; bytes: ArrayBuffer; type: string }

export function canRecoverBrowserDraft(owner: string, deadline: number) {
  return Date.now() < deadline && canAccessDraft(owner)
}

export function hasLocalDraft(owner: string, deadline: number) {
  if (!canRecoverBrowserDraft(owner, deadline)) return false
  return draftTransaction(DB_NAME, 'readonly', (store) => {
    if (!canRecoverBrowserDraft(owner, deadline)) return () => false
    const request = store.getKey(owner)
    return () => request.result !== undefined
  })
}

// Read both records in the same transaction. The old draft, images and revision
// stay untouched, even once a copy has been downloaded or saved to the cloud.
export async function readLocalDraft(owner: string, deadline: number) {
  if (!canRecoverBrowserDraft(owner, deadline)) return
  const { snapshot, images } = await draftTransaction(DB_NAME, 'readonly', (store) => {
    // The browser may have suspended this tab while opening the database.
    if (!canRecoverBrowserDraft(owner, deadline)) throw new Error('Draft unavailable')
    const draft = store.get(owner)
    const assets = store.get([owner, 'images'])
    return () => ({
      snapshot: draft.result as ZineSnapshot,
      images: (assets.result ?? []) as StoredImage[],
    })
  })
  if (!canRecoverBrowserDraft(owner, deadline)) return
  const stored = new Map(images.map((image) => [image.key, image]))
  const sources = Object.values(snapshot.elements).flatMap((element) => {
    if (element.type === 'image') return [element]
    if (isFillableShapeElement(element) && element.fillImage) return [element.fillImage]
    return []
  })
  for (const image of sources) {
    if (!(stored.get(image.src)?.bytes instanceof ArrayBuffer))
      throw new Error('Missing local image')
  }
  const urls = new Map<string, string>()
  for (const image of sources) {
    const asset = stored.get(image.src)!
    let url = urls.get(asset.key)
    if (!url) {
      url = URL.createObjectURL(new Blob([asset.bytes], { type: asset.type }))
      urls.set(asset.key, url)
    }
    image.src = url
  }
  return snapshot
}
