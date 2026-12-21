import { computed } from 'vue'
import { usePage } from '@inertiajs/vue3'
import { formatI18nMessage, type I18nParams } from '~/i18n'

export function useI18n() {
  const page = usePage()

  const locale = computed(() => page.props.locale)
  const locales = computed(() => page.props.locales ?? [])
  const currentLocale = computed(
    () => locales.value.find((item) => item.code === locale.value) ?? locales.value[0]
  )

  function t(key: string, data?: I18nParams | number): string {
    const language = currentLocale.value?.language ?? locale.value
    return formatI18nMessage(page.props.translations ?? {}, language, key, data)
  }

  return {
    locale,
    locales,
    currentLocale,
    t,
  }
}
