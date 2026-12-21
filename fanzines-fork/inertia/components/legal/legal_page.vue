<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '~/composables/use_i18n'
import SeoHead from '~/components/seo_head.vue'
import SiteHeader from '~/components/site_header.vue'
import SiteFooter from '~/components/site_footer.vue'
import LocalizedLink from '~/components/localized_link.vue'
import LegalRichText from '~/components/legal/legal_rich_text.vue'
import { toLines } from '~/utils/text_lines'

type LegalDoc = 'privacy' | 'terms'

type SectionSpec = {
  key: string
  items?: readonly string[]
  hasP2?: boolean
}

const props = defineProps<{
  doc: LegalDoc
}>()

const { t } = useI18n()

const SUMMARY_KEYS: Record<LegalDoc, readonly string[]> = {
  privacy: ['local', 'account', 'noSelling'],
  terms: ['yours', 'free', 'sharing'],
}

const SECTION_SPECS: Record<LegalDoc, readonly SectionSpec[]> = {
  privacy: [
    { key: 'controller', hasP2: true },
    { key: 'editor', hasP2: true },
    { key: 'publishing', hasP2: true },
    { key: 'account', items: ['identity', 'noPassword', 'scopes'] },
    {
      key: 'cookies',
      items: ['session', 'xsrf', 'lastLogin', 'posthog', 'googleAnalytics'],
      hasP2: true,
    },
    {
      key: 'services',
      items: [
        'google',
        'fonts',
        'polar',
        'posthog',
        'posthogReplay',
        'posthogSupport',
        'googleAnalytics',
      ],
      hasP2: true,
    },
    { key: 'retention', hasP2: true },
    { key: 'rights', items: ['access', 'deletion', 'revoke'], hasP2: true },
    { key: 'children' },
    { key: 'changes', hasP2: true },
  ],
  terms: [
    { key: 'about', hasP2: true },
    { key: 'service', hasP2: true },
    { key: 'plans', items: ['annual', 'lifetime'], hasP2: true },
    { key: 'content', items: ['ownership', 'hosting', 'responsibility'] },
    { key: 'publishing', hasP2: true },
    { key: 'conduct', items: ['lawful', 'security'], hasP2: true },
    { key: 'ip', hasP2: true },
    { key: 'availability', hasP2: true },
    { key: 'liability' },
    { key: 'changes', hasP2: true },
    { key: 'law', hasP2: true },
  ],
}

const summaryKeys = computed(() => SUMMARY_KEYS[props.doc])
const sections = computed(() => SECTION_SPECS[props.doc])
</script>

<template>
  <SeoHead
    :route="doc"
    :title="t(`legal.${doc}.seo.title`)"
    :social-title="`${t(`legal.${doc}.seo.title`)} | Fanzines`"
    :description="t(`legal.${doc}.seo.description`)"
    :image-alt="t(`legal.${doc}.seo.imageAlt`)"
  />

  <div class="legal-page">
    <a class="skip-link" href="#legal-content">{{ t('home.skip') }}</a>

    <SiteHeader active="legal" />

    <main id="legal-content">
      <section class="legal-hero" aria-labelledby="legal-title">
        <div class="band-inner legal-hero-grid">
          <div class="legal-hero-copy">
            <p class="legal-tag">{{ t(`legal.${doc}.tag`) }}</p>
            <h1 id="legal-title" class="legal-title">
              <span v-for="line in toLines(t(`legal.${doc}.title`))" :key="line">{{ line }}</span>
            </h1>
            <p class="legal-lede">{{ t(`legal.${doc}.lede`) }}</p>

            <nav class="legal-tabs" :aria-label="t('legal.nav.label')">
              <LocalizedLink
                to="privacy"
                class="legal-tab"
                :class="{ 'is-active': doc === 'privacy' }"
                :aria-current="doc === 'privacy' ? 'page' : undefined"
              >
                {{ t('legal.privacy.seo.title') }}
              </LocalizedLink>
              <LocalizedLink
                to="terms"
                class="legal-tab"
                :class="{ 'is-active': doc === 'terms' }"
                :aria-current="doc === 'terms' ? 'page' : undefined"
              >
                {{ t('legal.terms.seo.title') }}
              </LocalizedLink>
            </nav>
          </div>

          <aside class="summary-card" :aria-label="t(`legal.${doc}.summaryTitle`)">
            <p class="summary-eyebrow">{{ t(`legal.${doc}.summaryTitle`) }}</p>
            <ul class="summary-list">
              <li v-for="(itemKey, index) in summaryKeys" :key="itemKey" class="summary-item">
                <span class="summary-num" aria-hidden="true">{{
                  String(index + 1).padStart(2, '0')
                }}</span>
                <span>{{ t(`legal.${doc}.summary.${itemKey}`) }}</span>
              </li>
            </ul>
          </aside>
        </div>
      </section>

      <section class="legal-body">
        <div class="band-inner legal-body-grid">
          <aside class="legal-aside">
            <nav class="toc" :aria-label="t('legal.toc.title')">
              <p class="toc-title">{{ t('legal.toc.title') }}</p>
              <ol class="toc-list">
                <li v-for="(section, index) in sections" :key="section.key">
                  <a class="toc-link" :href="`#section-${section.key}`">
                    <span class="toc-num" aria-hidden="true">{{
                      String(index + 1).padStart(2, '0')
                    }}</span>
                    <span>{{ t(`legal.${doc}.sections.${section.key}.title`) }}</span>
                  </a>
                </li>
              </ol>
            </nav>

            <div class="contact-card">
              <p class="contact-title">{{ t('legal.contact.title') }}</p>
              <p class="contact-body">
                <LegalRichText message-key="legal.contact.body" />
              </p>
            </div>
          </aside>

          <article class="legal-article">
            <section
              v-for="(section, index) in sections"
              :id="`section-${section.key}`"
              :key="section.key"
              class="legal-section"
            >
              <div class="section-head">
                <span class="section-num" aria-hidden="true">{{
                  String(index + 1).padStart(2, '0')
                }}</span>
                <h2 class="section-title">
                  {{ t(`legal.${doc}.sections.${section.key}.title`) }}
                </h2>
              </div>

              <div class="section-content">
                <p class="section-text">
                  <LegalRichText :message-key="`legal.${doc}.sections.${section.key}.p1`" />
                </p>

                <ul v-if="section.items?.length" class="section-list">
                  <li v-for="itemKey in section.items" :key="itemKey" class="section-list-item">
                    <LegalRichText
                      :message-key="`legal.${doc}.sections.${section.key}.items.${itemKey}`"
                    />
                  </li>
                </ul>

                <p v-if="section.hasP2" class="section-text">
                  <LegalRichText :message-key="`legal.${doc}.sections.${section.key}.p2`" />
                </p>
              </div>
            </section>
          </article>
        </div>
      </section>
    </main>

    <SiteFooter />
  </div>
</template>

<style scoped>
.legal-page {
  display: flex;
  min-width: 320px;
  min-height: 100dvh;
  flex-direction: column;
  overflow-x: clip;
  background: var(--mc-bg);
  color: var(--mc-ink);
  font-family: var(--mc-font-ui);
}

.legal-page a:focus-visible {
  outline: 2px solid var(--mc-accent);
  outline-offset: 3px;
  border-radius: 2px;
}

.skip-link {
  position: fixed;
  top: 10px;
  left: 10px;
  z-index: 40;
  padding: 10px 14px;
  border-radius: 4px;
  background: var(--mc-accent);
  color: var(--mc-ink);
  font-weight: 600;
  transform: translateY(-160%);
  transition: transform 160ms ease;
}

.skip-link:focus {
  transform: translateY(0);
}

.band-inner {
  max-width: 1440px;
  margin-inline: auto;
  padding-inline: 48px;
}

/* Hero on Cutting Mat */

.legal-hero {
  padding-block: 56px 72px;
  background-color: var(--mc-mat);
  background-image:
    linear-gradient(to right, rgb(255 255 255 / 4.5%) 1px, transparent 1px),
    linear-gradient(to bottom, rgb(255 255 255 / 4.5%) 1px, transparent 1px);
  background-size: 48px 48px;
  color: var(--mc-mat-text);
}

.legal-hero-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr);
  align-items: end;
  gap: 56px;
}

.legal-hero-copy {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 20px;
  min-width: 0;
}

.legal-tag {
  margin: 0;
  color: var(--mc-mat-muted);
  font-family: var(--mc-font-mono);
  font-size: 12px;
  letter-spacing: 0.05em;
  text-transform: uppercase;
}

.legal-title {
  margin: 0;
  color: var(--mc-mat-text);
  font-family: var(--mc-font-display);
  font-size: clamp(2.4rem, 4.6vw, 3.75rem);
  font-weight: 700;
  letter-spacing: -0.03em;
  line-height: 1.02;
}

.legal-title span {
  display: block;
}

.legal-lede {
  max-width: 560px;
  margin: 0;
  color: var(--mc-mat-text);
  font-size: 17px;
  line-height: 1.55;
  opacity: 0.9;
}

.legal-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  padding-top: 8px;
}

.legal-tab {
  padding: 9px 16px;
  border: 1px solid var(--mc-mat-line);
  border-radius: 4px;
  color: var(--mc-mat-muted);
  font-size: 14px;
  font-weight: 600;
  line-height: 1.2;
  transition:
    border-color 160ms ease,
    background 160ms ease,
    color 160ms ease;
}

.legal-tab:hover {
  border-color: var(--mc-mat-text);
  color: var(--mc-mat-text);
}

.legal-tab.is-active {
  border-color: var(--mc-accent);
  background: var(--mc-accent);
  color: var(--mc-ink);
}

.summary-card {
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding: 28px;
  border: 1px solid var(--mc-mat-line);
  border-radius: 6px;
  background: rgb(20 44 38 / 72%);
}

.summary-eyebrow {
  margin: 0;
  color: var(--mc-accent-on-mat);
  font-family: var(--mc-font-mono);
  font-size: 12px;
  letter-spacing: 0.05em;
  text-transform: uppercase;
}

.summary-list {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.summary-item {
  display: flex;
  align-items: flex-start;
  gap: 14px;
  color: var(--mc-mat-text);
  font-size: 15px;
  line-height: 1.5;
}

.summary-num {
  flex: none;
  color: var(--mc-accent-on-mat);
  font-family: var(--mc-font-mono);
  font-size: 13px;
  line-height: 1.6;
}

/* Body on Crisp White */

.legal-body {
  padding-block: 72px 96px;
  background: var(--mc-bg);
}

.legal-body-grid {
  display: grid;
  grid-template-columns: 280px minmax(0, 1fr);
  align-items: start;
  gap: 72px;
}

.legal-aside {
  position: sticky;
  top: 32px;
  display: flex;
  flex-direction: column;
  gap: 28px;
}

.toc {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.toc-title {
  margin: 0;
  color: var(--mc-muted);
  font-family: var(--mc-font-mono);
  font-size: 12px;
  letter-spacing: 0.05em;
  text-transform: uppercase;
}

.toc-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.toc-link {
  display: flex;
  align-items: baseline;
  gap: 10px;
  color: var(--mc-muted);
  font-size: 14px;
  line-height: 1.4;
  transition: color 150ms ease;
}

.toc-link:hover {
  color: var(--mc-ink);
  text-decoration: underline;
  text-underline-offset: 3px;
}

.toc-num {
  flex: none;
  color: var(--mc-accent);
  font-family: var(--mc-font-mono);
  font-size: 12px;
}

.contact-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 20px;
  border: 1px solid var(--mc-line);
  border-radius: 6px;
  background: var(--mc-surface);
}

.contact-title {
  margin: 0;
  color: var(--mc-ink);
  font-size: 15px;
  font-weight: 600;
  line-height: 1.3;
}

.contact-body {
  margin: 0;
  color: var(--mc-muted);
  font-size: 14px;
  line-height: 1.55;
}

/* Article */

.legal-article {
  min-width: 0;
  max-width: 720px;
}

.legal-section {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding-block: 32px;
  scroll-margin-top: 32px;
}

.legal-section:first-child {
  padding-top: 0;
}

.legal-section + .legal-section {
  border-top: 1px solid var(--mc-line);
}

.section-head {
  display: flex;
  align-items: baseline;
  gap: 14px;
}

.section-num {
  flex: none;
  color: var(--mc-accent);
  font-family: var(--mc-font-mono);
  font-size: 14px;
  line-height: 1.2;
}

.section-title {
  margin: 0;
  color: var(--mc-ink);
  font-family: var(--mc-font-display);
  font-size: 24px;
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.2;
}

.section-content {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding-left: 34px;
}

.section-text {
  margin: 0;
  color: var(--mc-ink);
  font-size: 16px;
  line-height: 1.65;
}

.section-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-left: 20px;
  list-style: disc;
}

.section-list-item {
  color: var(--mc-ink);
  font-size: 16px;
  line-height: 1.65;
}

.section-list-item::marker {
  color: var(--mc-accent);
}

/* Responsive */

@media (max-width: 1040px) {
  .band-inner {
    padding-inline: 28px;
  }

  .legal-hero-grid {
    grid-template-columns: minmax(0, 1fr);
    gap: 36px;
  }

  .legal-body-grid {
    grid-template-columns: minmax(0, 1fr);
    gap: 44px;
  }

  .legal-aside {
    position: static;
  }
}

@media (max-width: 760px) {
  .band-inner {
    padding-inline: 18px;
  }

  .legal-hero {
    padding-block: 36px 48px;
  }

  .summary-card {
    padding: 20px;
  }

  .legal-body {
    padding-block: 48px 64px;
  }

  .section-content {
    padding-left: 0;
  }
}
</style>
