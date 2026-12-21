<script setup lang="ts">
import { computed } from 'vue'
import { Link } from '@adonisjs/inertia/vue'
import { useI18n } from '~/composables/use_i18n'

const props = defineProps<{
  to:
    | 'home'
    | 'editor'
    | 'zines'
    | 'zineEdit'
    | 'templates'
    | 'guide'
    | 'comparison'
    | 'pro'
    | 'support'
    | 'login'
    | 'signup'
    | 'privacy'
    | 'terms'
  locale?: string
  zineId?: number
  qs?: Record<string, string | number | boolean>
}>()

const { locale: activeLocale, locales, currentLocale } = useI18n()

const resolvedLocale = computed(() =>
  props.locale ? locales.value.find((item) => item.code === props.locale) : currentLocale.value
)
const targetCode = computed(() => resolvedLocale.value?.code ?? props.locale ?? activeLocale.value)
const isDefaultLocale = computed(() => resolvedLocale.value?.isDefault ?? false)
</script>

<template>
  <Link v-if="to === 'home' && isDefaultLocale" route="home" :qs="props.qs">
    <slot />
  </Link>
  <Link
    v-else-if="to === 'home'"
    route="localized.home"
    :params="{ locale: targetCode }"
    :qs="props.qs"
  >
    <slot />
  </Link>
  <Link v-else-if="to === 'editor' && isDefaultLocale" route="editor" :qs="props.qs">
    <slot />
  </Link>
  <Link
    v-else-if="to === 'editor'"
    route="localized.editor"
    :params="{ locale: targetCode }"
    :qs="props.qs"
  >
    <slot />
  </Link>
  <Link v-else-if="to === 'zines' && isDefaultLocale" route="zines.index" :qs="props.qs">
    <slot />
  </Link>
  <Link
    v-else-if="to === 'zines'"
    route="localized.zines.index"
    :params="{ locale: targetCode }"
    :qs="props.qs"
  >
    <slot />
  </Link>
  <Link
    v-else-if="to === 'zineEdit' && props.zineId !== undefined && isDefaultLocale"
    route="zines.edit"
    :params="{ id: props.zineId }"
    :qs="props.qs"
  >
    <slot />
  </Link>
  <Link
    v-else-if="to === 'zineEdit' && props.zineId !== undefined"
    route="localized.zines.edit"
    :params="{ locale: targetCode, id: props.zineId }"
    :qs="props.qs"
  >
    <slot />
  </Link>
  <Link v-else-if="to === 'templates' && isDefaultLocale" route="templates" :qs="props.qs">
    <slot />
  </Link>
  <Link
    v-else-if="to === 'templates'"
    route="localized.templates"
    :params="{ locale: targetCode }"
    :qs="props.qs"
  >
    <slot />
  </Link>
  <Link v-else-if="to === 'guide' && isDefaultLocale" route="guide" :qs="props.qs">
    <slot />
  </Link>
  <Link
    v-else-if="to === 'guide'"
    route="localized.guide"
    :params="{ locale: targetCode }"
    :qs="props.qs"
  >
    <slot />
  </Link>
  <Link v-else-if="to === 'comparison' && isDefaultLocale" route="comparison" :qs="props.qs">
    <slot />
  </Link>
  <Link
    v-else-if="to === 'comparison'"
    route="localized.comparison"
    :params="{ locale: targetCode }"
    :qs="props.qs"
  >
    <slot />
  </Link>
  <Link v-else-if="to === 'pro' && isDefaultLocale" route="pro_pages.show" :qs="props.qs">
    <slot />
  </Link>
  <Link
    v-else-if="to === 'pro'"
    route="localized.pro_pages.show"
    :params="{ locale: targetCode }"
    :qs="props.qs"
  >
    <slot />
  </Link>
  <Link
    v-else-if="to === 'support' && isDefaultLocale"
    route="support_messages.create"
    :qs="props.qs"
  >
    <slot />
  </Link>
  <Link
    v-else-if="to === 'support'"
    route="localized.support_messages.create"
    :params="{ locale: targetCode }"
    :qs="props.qs"
  >
    <slot />
  </Link>
  <Link v-else-if="to === 'privacy' && isDefaultLocale" route="privacy" :qs="props.qs">
    <slot />
  </Link>
  <Link
    v-else-if="to === 'privacy'"
    route="localized.privacy"
    :params="{ locale: targetCode }"
    :qs="props.qs"
  >
    <slot />
  </Link>
  <Link v-else-if="to === 'terms' && isDefaultLocale" route="terms" :qs="props.qs">
    <slot />
  </Link>
  <Link
    v-else-if="to === 'terms'"
    route="localized.terms"
    :params="{ locale: targetCode }"
    :qs="props.qs"
  >
    <slot />
  </Link>
  <Link v-else-if="to === 'login' && isDefaultLocale" route="sessions.create" :qs="props.qs">
    <slot />
  </Link>
  <Link
    v-else-if="to === 'login'"
    route="localized.sessions.create"
    :params="{ locale: targetCode }"
    :qs="props.qs"
  >
    <slot />
  </Link>
  <Link v-else-if="isDefaultLocale" route="accounts.create" :qs="props.qs">
    <slot />
  </Link>
  <Link v-else route="localized.accounts.create" :params="{ locale: targetCode }" :qs="props.qs">
    <slot />
  </Link>
</template>
