import { useI18n } from '~/composables/use_i18n'
import { usePageLayouts } from '~/composables/use_page_layouts'
import { useZineToast } from '~/composables/use_zine_toast'
import { useZineAnalytics } from '~/composables/use_zine_analytics'
import { useZinePageLabels } from '~/composables/use_zine_page_labels'
import { useZineStore } from '~/composables/use_zine_store'
import { PAGE_IDS, type PageId, type PageStyle, type ZineElementDraft } from '~/types/zine'
import {
  buildHouseZineCopy,
  createHouseZineDrafts,
  HOUSE_ZINE_TEMPLATE_ID,
} from '~/utils/house_zine_pdf'
import { mapPages } from '~/utils/zine_layout'
import { getTemplatePageStyles, getZineTemplate, type ZineTemplateId } from '~/utils/zine_templates'

export type TemplateInputMethod = 'picker' | 'url_param'
export type StarterTemplateId = ZineTemplateId | typeof HOUSE_ZINE_TEMPLATE_ID

export function resolveStarterTemplateId(id: string | null | undefined): StarterTemplateId | null {
  if (!id) return null
  if (id === HOUSE_ZINE_TEMPLATE_ID) return HOUSE_ZINE_TEMPLATE_ID
  return getZineTemplate(id)?.id ?? null
}

export function useZineTemplates() {
  const { elementCount, replaceZine } = useZineStore()
  const { buildLayout, fitTextHeights, refitTextHeightsAfterFontLoad } = usePageLayouts()
  const toast = useZineToast()
  const { t } = useI18n()
  const { pageShortLabel } = useZinePageLabels()
  const { trackZineEvent } = useZineAnalytics()

  const templateName = (id: StarterTemplateId) =>
    id === HOUSE_ZINE_TEMPLATE_ID
      ? t('home.houseZine.p1Title')
      : t(`editor.starters.items.${id}.name`)
  const templateTagline = (id: ZineTemplateId) => t(`editor.starters.items.${id}.tagline`)

  function buildStarterContent(
    id: StarterTemplateId
  ): { pages: Record<PageId, ZineElementDraft[]>; pageStyles: Record<PageId, PageStyle> } | null {
    if (id === HOUSE_ZINE_TEMPLATE_ID) {
      const { pages: rawPages, pageStyles } = createHouseZineDrafts(
        buildHouseZineCopy(t, pageShortLabel)
      )
      return { pages: mapPages((pageId) => fitTextHeights(rawPages[pageId])), pageStyles }
    }

    const template = getZineTemplate(id)
    if (!template) return null
    return {
      pages: mapPages((pageId) => fitTextHeights(buildLayout(template.pages[pageId]))),
      pageStyles: getTemplatePageStyles(template),
    }
  }

  function applyTemplate(id: StarterTemplateId, inputMethod: TemplateInputMethod) {
    const content = buildStarterContent(id)
    if (!content) return

    const { pages, pageStyles } = content
    const elementIds = replaceZine(pages, pageStyles)
    refitTextHeightsAfterFontLoad(
      PAGE_IDS.flatMap((pageId) => pages[pageId]),
      elementIds
    )

    trackZineEvent('zine_template_applied', {
      template_id: id,
      input_method: inputMethod,
      element_count: elementCount.value,
    })

    toast.add({ title: t('editor.starters.applied', { template: templateName(id) }) })
  }

  return { templateName, templateTagline, applyTemplate }
}
