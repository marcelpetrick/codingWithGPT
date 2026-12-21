<script setup lang="ts">
import { computed } from 'vue'
import { Head } from '@inertiajs/vue3'
import { client } from '~/client'
import { useI18n } from '~/composables/use_i18n'

const props = withDefaults(
  defineProps<{
    route:
      | 'home'
      | 'editor'
      | 'templates'
      | 'guide'
      | 'comparison'
      | 'pro_pages.show'
      | 'support_messages.create'
      | 'privacy'
      | 'terms'
    title: string
    socialTitle: string
    description: string
    socialDescription?: string
    imageAlt: string
    ogType?: 'website' | 'article'
  }>(),
  {
    socialDescription: undefined,
    ogType: 'website',
  }
)

const SITE_URL = 'https://fanzines.app'

const { locales, currentLocale } = useI18n()

const defaultUrl = computed(() => SITE_URL + client.urlFor(props.route))

function urlForLocale(code: string, isDefault: boolean) {
  if (isDefault) return defaultUrl.value
  return SITE_URL + client.urlFor(`localized.${props.route}`, { locale: code })
}

const canonicalUrl = computed(() =>
  currentLocale.value
    ? urlForLocale(currentLocale.value.code, currentLocale.value.isDefault)
    : defaultUrl.value
)
const alternates = computed(() =>
  locales.value.flatMap((item) => {
    const href = urlForLocale(item.code, item.isDefault)
    const baseLanguage = item.language.split('-')[0]
    if (baseLanguage === item.language) {
      return [{ hreflang: item.language, href }]
    }
    return [
      { hreflang: baseLanguage, href },
      { hreflang: item.language, href },
    ]
  })
)
const ogLocale = computed(() => currentLocale.value?.ogLocale ?? 'es_LA')
const ogAlternateLocales = computed(() =>
  locales.value
    .filter((item) => item.code !== currentLocale.value?.code)
    .map((item) => item.ogLocale)
)
const ogDescription = computed(() => props.socialDescription ?? props.description)
const socialImage = computed(() => {
  const locale = currentLocale.value
  if (!locale || locale.isDefault) {
    return `${SITE_URL}/images/og-fanzines.png`
  }

  return `${SITE_URL}/images/og-fanzines-${locale.code}.png`
})
</script>

<template>
  <Head :title="title">
    <meta name="description" :content="description" />
    <meta name="robots" content="index, follow" />
    <link rel="canonical" :href="canonicalUrl" />
    <link
      v-for="alt in alternates"
      :key="alt.hreflang"
      rel="alternate"
      :hreflang="alt.hreflang"
      :href="alt.href"
    />
    <link rel="alternate" hreflang="x-default" :href="defaultUrl" />
    <slot />
    <meta property="og:title" :content="socialTitle" />
    <meta property="og:description" :content="ogDescription" />
    <meta property="og:type" :content="props.ogType" />
    <meta property="og:site_name" content="Fanzines" />
    <meta property="og:url" :content="canonicalUrl" />
    <meta property="og:locale" :content="ogLocale" />
    <meta
      v-for="altLocale in ogAlternateLocales"
      :key="altLocale"
      property="og:locale:alternate"
      :content="altLocale"
    />
    <meta property="og:image" :content="socialImage" />
    <meta property="og:image:type" content="image/png" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" :content="imageAlt" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" :content="socialTitle" />
    <meta name="twitter:description" :content="ogDescription" />
    <meta name="twitter:image" :content="socialImage" />
    <meta name="twitter:image:alt" :content="imageAlt" />
  </Head>
</template>
