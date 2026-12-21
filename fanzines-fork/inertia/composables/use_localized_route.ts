import { useI18n } from '~/composables/use_i18n'

export type LocalizedRouteName =
  | 'home'
  | 'editor'
  | 'templates'
  | 'guide'
  | 'pro_pages.show'
  | 'support_messages.create'
  | 'support_messages.store'
  | 'zines.index'
  | 'sessions.create'
  | 'sessions.destroy'
  | 'accounts.create'
  | 'billing_checkouts.store'
  | 'billing_portal_sessions.store'
  | 'privacy'
  | 'terms'

export const COMPONENT_TO_LOCALIZED_TARGET = {
  'home': 'home',
  'zines/index': 'zines',
  'templates': 'templates',
  'guide': 'guide',
  'comparison': 'comparison',
  'pro': 'pro',
  'support': 'support',
  'auth/login': 'login',
  'auth/signup': 'signup',
  'legal/privacy': 'privacy',
  'legal/terms': 'terms',
} as const

export function useLocalizedRoute() {
  const { locale, currentLocale } = useI18n()

  function localizedForm<T extends LocalizedRouteName>(route: T) {
    return currentLocale.value?.isDefault
      ? { route }
      : { route: `localized.${route}` as const, params: { locale: locale.value } }
  }

  function localizedVisit<T extends LocalizedRouteName>(
    route: T,
    qs?: Record<string, string | number>
  ) {
    const query = qs ? { qs } : {}
    return currentLocale.value?.isDefault
      ? { route, ...query }
      : { route: `localized.${route}` as const, routeParams: { locale: locale.value }, ...query }
  }

  function localizedZineEditVisit(id: string | number) {
    return currentLocale.value?.isDefault
      ? { route: 'zines.edit' as const, routeParams: { id } }
      : { route: 'localized.zines.edit' as const, routeParams: { locale: locale.value, id } }
  }

  return { localizedForm, localizedVisit, localizedZineEditVisit }
}
