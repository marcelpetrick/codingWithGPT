import { computed, onBeforeMount, watchEffect } from 'vue'
import { PAGE_IDS, type PageId, type PageStyle, type ZineElement } from '~/types/zine'
import { hydrateCloudDocument, type CloudDocumentSource } from '~/utils/cloud_asset_urls'
import { clearCachedHtmlImages, setSignedImageUrls } from '~/utils/zine_image_cache'

export function useReaderDocument(source: () => CloudDocumentSource) {
  onBeforeMount(() => {
    watchEffect((onCleanup) => {
      setSignedImageUrls(source())
      onCleanup(clearCachedHtmlImages)
    })
  })

  const hydrated = computed(() => hydrateCloudDocument(source()))

  const elementsByPage = computed(() => {
    const map = {} as Record<PageId, ZineElement[]>
    for (const pageId of PAGE_IDS) {
      map[pageId] = (hydrated.value.pageElementIds[pageId] ?? [])
        .map((id) => hydrated.value.elements[id])
        .filter((element): element is ZineElement => Boolean(element))
    }
    return map
  })

  const pageStyles = computed<Record<PageId, PageStyle>>(() => hydrated.value.pageStyles)

  return { hydrated, elementsByPage, pageStyles }
}
