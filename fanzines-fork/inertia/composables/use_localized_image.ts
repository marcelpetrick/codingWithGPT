import { useI18n } from '~/composables/use_i18n'

// Images with lettering in them (the editor screenshot, the fold guide)
// have an English twin next to the Spanish original, named with an -en suffix.
export function useLocalizedImage() {
  const { currentLocale } = useI18n()

  return (path: string) => {
    if (currentLocale.value?.imageVariant !== 'en') return path
    return /\.\w+$/.test(path) ? path.replace(/(\.\w+)$/, '-en$1') : `${path}-en`
  }
}
