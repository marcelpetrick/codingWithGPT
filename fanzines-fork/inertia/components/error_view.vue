<script setup lang="ts">
import { Head } from '@inertiajs/vue3'
import { useI18n } from '~/composables/use_i18n'
import SiteHeader from '~/components/site_header.vue'
import LocalizedLink from '~/components/localized_link.vue'
import Icon from '~/components/ui/icon.vue'
import { toLines } from '~/utils/text_lines'

defineProps<{
  kind: 'notFound' | 'generic'
  status: number
}>()

const { t } = useI18n()
</script>

<template>
  <Head :title="t(`error.${kind}.headTitle`)">
    <meta name="robots" content="noindex, nofollow" />
  </Head>

  <div class="error-page">
    <SiteHeader active="error" :show-auth="false" />

    <main class="error-main">
      <div class="error-inner">
        <p class="error-tag">{{ t(`error.${kind}.tag`, { status }) }}</p>
        <h1 class="error-title">
          <span v-for="line in toLines(t(`error.${kind}.title`))" :key="line">{{ line }}</span>
        </h1>
        <p class="error-text">{{ t(`error.${kind}.text`) }}</p>
        <div class="error-actions">
          <LocalizedLink to="editor" class="btn btn-accent">
            {{ t('error.create') }}
            <Icon class="btn-icon" name="i-lucide-arrow-right" aria-hidden="true" />
          </LocalizedLink>
          <LocalizedLink to="home" class="btn btn-on-mat">
            {{ t('error.home') }}
          </LocalizedLink>
        </div>
      </div>
    </main>
  </div>
</template>

<style scoped>
.error-page {
  display: flex;
  min-width: 320px;
  min-height: 100dvh;
  flex-direction: column;
  overflow-x: clip;
  background-color: var(--mc-mat);
  background-image:
    linear-gradient(to right, rgb(255 255 255 / 4.5%) 1px, transparent 1px),
    linear-gradient(to bottom, rgb(255 255 255 / 4.5%) 1px, transparent 1px);
  background-size: 48px 48px;
  color: var(--mc-mat-text);
  font-family: var(--mc-font-ui);
}

.error-page a:focus-visible {
  outline: 2px solid var(--mc-accent);
  outline-offset: 3px;
  border-radius: 2px;
}

.error-main {
  display: flex;
  flex: 1;
  align-items: center;
  padding: 56px 48px 96px;
}

.error-inner {
  display: flex;
  width: 100%;
  max-width: 1344px;
  margin-inline: auto;
  flex-direction: column;
  align-items: flex-start;
  gap: 24px;
}

.error-tag {
  margin: 0;
  color: var(--mc-accent-on-mat);
  font-family: var(--mc-font-mono);
  font-size: 13px;
  letter-spacing: 0.05em;
  text-transform: uppercase;
}

.error-title {
  margin: 0;
  color: var(--mc-mat-text);
  font-family: var(--mc-font-display);
  font-size: clamp(2.8rem, 6.5vw, 4.75rem);
  font-weight: 700;
  letter-spacing: -0.03em;
  line-height: 1.02;
}

.error-title span {
  display: block;
}

.error-text {
  max-width: 520px;
  margin: 0;
  color: var(--mc-mat-text);
  font-size: 18px;
  line-height: 1.55;
  opacity: 0.88;
}

.error-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  padding-top: 8px;
}

.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 14px 22px;
  border: 1px solid transparent;
  border-radius: 4px;
  font-size: 15px;
  font-weight: 600;
  line-height: 1.2;
  transition:
    background 160ms ease,
    border-color 160ms ease;
}

.btn-accent {
  background: var(--mc-accent);
  color: var(--mc-ink);
}

.btn-accent:hover {
  background: var(--mc-accent-hover);
}

.btn-on-mat {
  border-color: var(--mc-mat-line);
  background: transparent;
  color: var(--mc-mat-text);
}

.btn-on-mat:hover {
  border-color: var(--mc-mat-text);
  background: rgb(255 255 255 / 7%);
}

.btn-icon {
  width: 16px;
  height: 16px;
}

@media (max-width: 760px) {
  .error-main {
    padding: 36px 18px 64px;
  }

  .error-actions {
    width: 100%;
    flex-direction: column;
    align-items: stretch;
  }
}
</style>
