<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '~/composables/use_i18n'
import LocalizedLink from '~/components/localized_link.vue'

const props = defineProps<{
  messageKey: string
}>()

const { t } = useI18n()

const EMAIL_TOKEN = '__EMAIL__'
const AUTHOR_TOKEN = '__AUTHOR__'
const REPO_TOKEN = '__REPO__'
const PRIVACY_TOKEN = '__PRIVACY__'
const TERMS_TOKEN = '__TERMS__'

const TOKEN_PATTERN = new RegExp(
  `(${EMAIL_TOKEN}|${AUTHOR_TOKEN}|${REPO_TOKEN}|${PRIVACY_TOKEN}|${TERMS_TOKEN})`
)

const parts = computed(() =>
  t(props.messageKey, {
    email: EMAIL_TOKEN,
    author: AUTHOR_TOKEN,
    repo: REPO_TOKEN,
    privacy: PRIVACY_TOKEN,
    terms: TERMS_TOKEN,
  }).split(TOKEN_PATTERN)
)
</script>

<template>
  <template v-for="(part, index) in parts" :key="index">
    <a v-if="part === EMAIL_TOKEN" class="legal-inline-link" href="mailto:info@fanzines.app">{{
      'info@fanzines.app'
    }}</a>
    <a
      v-else-if="part === AUTHOR_TOKEN"
      class="legal-inline-link"
      href="https://krthr.co"
      target="_blank"
      rel="author me noopener noreferrer"
      >{{ 'Wilson Tovar' }}</a
    >
    <a
      v-else-if="part === REPO_TOKEN"
      class="legal-inline-link"
      href="https://github.com/krthr/fanzines.app"
      target="_blank"
      rel="noopener noreferrer"
      >{{ 'GitHub' }}</a
    >
    <LocalizedLink v-else-if="part === PRIVACY_TOKEN" class="legal-inline-link" to="privacy">{{
      t('legal.privacy.seo.title')
    }}</LocalizedLink>
    <LocalizedLink v-else-if="part === TERMS_TOKEN" class="legal-inline-link" to="terms">{{
      t('legal.terms.seo.title')
    }}</LocalizedLink>
    <template v-else>{{ part }}</template>
  </template>
</template>

<style scoped>
.legal-inline-link {
  color: var(--mc-ink);
  font-weight: 600;
  text-decoration: underline;
  text-decoration-thickness: 1px;
  text-underline-offset: 3px;
  transition: color 160ms ease;
}

.legal-inline-link:hover {
  color: var(--mc-accent);
}

.legal-inline-link:focus-visible {
  outline: 2px solid var(--mc-accent);
  outline-offset: 2px;
}
</style>
