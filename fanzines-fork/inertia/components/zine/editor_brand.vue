<script setup lang="ts">
import { useI18n } from '~/composables/use_i18n'
import LocalizedLink from '~/components/localized_link.vue'
import Icon from '~/components/ui/icon.vue'

// Shared by the editor top bar and the SSR fallback in pages/editor.vue,
// so the static HTML and the hydrated editor show the same H1 and home link.
// Its styles live in editor.css for the same reason.
const { t } = useI18n()
</script>

<template>
  <div class="ed-brand">
    <LocalizedLink to="home" class="ed-brand-mark" :aria-label="t('app.homeLabel')">
      <Icon class="ed-brand-icon" name="i-lucide-arrow-left" aria-hidden="true" />
    </LocalizedLink>
    <div class="ed-brand-text">
      <h1 class="ed-brand-name">
        {{ t('editor.brand.title') }}
      </h1>
      <p class="ed-brand-status">
        {{ t('editor.brand.status') }}
      </p>
    </div>
  </div>
</template>
