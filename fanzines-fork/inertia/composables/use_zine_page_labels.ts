import { useI18n } from '~/composables/use_i18n'
import { getPageNumber, type PageId } from '~/types/zine'

type PageNameForm = 'label' | 'name' | 'place'

// The names of the eight pages in the current language.
export function useZinePageLabels() {
  const { t } = useI18n()

  function named(form: PageNameForm, pageId: PageId) {
    if (pageId === 'front-cover') return t(`pages.${form}.frontCover`)
    if (pageId === 'back-cover') return t(`pages.${form}.backCover`)
    return t(`pages.${form}.inner`, { n: getPageNumber(pageId) })
  }

  // "Portada", "Página 1": a heading or an accessible name.
  const pageLabel = (pageId: PageId) => named('label', pageId)

  // "portada", "página 1": inside a phrase, as in "Editar página 1".
  const pageName = (pageId: PageId) => named('name', pageId)

  // "la portada", "la página 1": where something goes.
  const pagePlace = (pageId: PageId) => named('place', pageId)

  // "Portada", "1", "Contra": under a thumbnail.
  function pageShortLabel(pageId: PageId) {
    if (pageId === 'front-cover') return t('pages.short.frontCover')
    if (pageId === 'back-cover') return t('pages.short.backCover')
    return String(getPageNumber(pageId))
  }

  // Short and full labels for a solo cover or a 2-page spread in review previews.
  function spreadLabels(pageIds: readonly PageId[]) {
    if (pageIds.length === 2) {
      const leftNumber = getPageNumber(pageIds[0])
      const rightNumber = getPageNumber(pageIds[1])
      return {
        shortLabel: `${leftNumber}–${rightNumber}`,
        fullLabel: t('editor.review.reader.spreadPages', {
          left: leftNumber,
          right: rightNumber,
        }),
      }
    }

    const soloPage = pageIds[0]
    return {
      shortLabel: pageShortLabel(soloPage),
      fullLabel: pageLabel(soloPage),
    }
  }

  return {
    pageLabel,
    pageName,
    pagePlace,
    pageShortLabel,
    spreadLabels,
  }
}
