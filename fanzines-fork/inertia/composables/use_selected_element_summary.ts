import { computed, type Ref } from 'vue'
import { useI18n } from '~/composables/use_i18n'
import { useZinePageLabels } from '~/composables/use_zine_page_labels'
import { useZineStore } from '~/composables/use_zine_store'
import { PANEL_SIZE_LABEL, formatElementSize } from '~/utils/zine_layout'

export function useSelectedElementSummary(options?: {
  fallbackToPage?: boolean
  editingText?: Ref<boolean>
}) {
  const { t } = useI18n()
  const { state, selectedElement } = useZineStore()
  const { pageLabel } = useZinePageLabels()

  const title = computed(() => {
    const element = selectedElement.value
    if (!element) {
      return options?.fallbackToPage ? pageLabel(state.value.selectedPageId) : ''
    }
    if (options?.editingText?.value && element.type === 'text') {
      return t('editor.inspector.editingText')
    }
    if (element.type === 'image') return t('editor.inspector.image')
    if (element.type === 'text') return t('editor.inspector.text')
    return t(`editor.shapes.${element.type}`)
  })

  const sizeLabel = computed(() => {
    const element = selectedElement.value
    if (!element) return options?.fallbackToPage ? PANEL_SIZE_LABEL : ''
    return formatElementSize(element.type, element.width, element.height)
  })

  return { title, sizeLabel }
}
