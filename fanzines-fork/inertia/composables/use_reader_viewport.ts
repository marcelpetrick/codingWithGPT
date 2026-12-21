import { onBeforeUnmount, onMounted, ref } from 'vue'
import type { ZineElement } from '~/types/zine'
import {
  EDITOR_FONTS_STYLESHEET_HREF,
  ensureFontStylesheet,
  ensureZineFontsLoaded,
} from '~/utils/zine_fonts'

const COMPACT_MEDIA_QUERY = '(max-width: 700px), (max-width: 960px) and (max-height: 520px)'

export function useReaderViewport(getElements: () => ZineElement[]) {
  const isCompactLayout = ref(false)
  let compactMedia: MediaQueryList | null = null

  function syncLayout() {
    isCompactLayout.value = compactMedia?.matches ?? false
  }

  onMounted(() => {
    compactMedia = window.matchMedia(COMPACT_MEDIA_QUERY)
    syncLayout()
    compactMedia.addEventListener('change', syncLayout)
    ensureFontStylesheet(EDITOR_FONTS_STYLESHEET_HREF, 'editor')
    void ensureZineFontsLoaded(getElements())
  })

  onBeforeUnmount(() => {
    compactMedia?.removeEventListener('change', syncLayout)
  })

  return { isCompactLayout }
}
