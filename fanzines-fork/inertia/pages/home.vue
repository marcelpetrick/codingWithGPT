<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useBrowserDraftDeadline } from '~/composables/use_browser_draft_deadline'
import { useI18n } from '~/composables/use_i18n'
import { usePwa } from '~/composables/use_pwa'
import { useZineAnalytics } from '~/composables/use_zine_analytics'
import { useZinePageLabels } from '~/composables/use_zine_page_labels'
import { useZineToast } from '~/composables/use_zine_toast'
import FanzinesLayout from '~/layouts/fanzines.vue'
import SeoHead from '~/components/seo_head.vue'
import SiteHeader from '~/components/site_header.vue'
import SiteFooter from '~/components/site_footer.vue'
import LocalizedLink from '~/components/localized_link.vue'
import HomeSample from '~/components/home_sample.vue'
import LayoutPreview from '~/components/zine/layout_preview.vue'
import ClientOnly from '~/components/ui/client_only.vue'
import Icon from '~/components/ui/icon.vue'
import { buildPageLayoutElements } from '~/utils/page_layouts'
import { toLines } from '~/utils/text_lines'
import { HOME_PREVIEW_FONTS_STYLESHEET_HREF, ensureFontStylesheet } from '~/utils/zine_fonts'
import { getTemplatePageStyles, getZineTemplate, type ZineTemplateId } from '~/utils/zine_templates'
import { buildHouseZineCopy, createHouseZineState } from '~/utils/house_zine_pdf'
import {
  HOUSE_ZINE_CLOSING_MARKET,
  HOUSE_ZINE_IMAGES,
  HOUSE_ZINE_SIZES,
} from '~/utils/house_zine_images'

defineOptions({ layout: FanzinesLayout })

const SHOWCASE_TEMPLATES: readonly { id: ZineTemplateId; categoryKey: string }[] = [
  { id: 'photo-zine', categoryKey: 'home.templates.categories.photo' },
  { id: 'recipe-zine', categoryKey: 'home.templates.categories.text' },
  { id: 'manifesto', categoryKey: 'home.templates.categories.editorial' },
  { id: 'field-notebook', categoryKey: 'home.templates.categories.collage' },
]

const FAQS = [
  'need',
  'formats',
  'account',
  'plans',
  'save',
  'blackAndWhite',
  'fold',
  'origin',
] as const
const POCKETMOD_TOKEN = '__POCKETMOD__'
const BOOKBINDER_TOKEN = '__BOOKBINDER__'
const PREVIEW_YEAR = new Date().getUTCFullYear()

const { t } = useI18n()
const browserDraftDeadline = useBrowserDraftDeadline()
const { canInstall, promptInstall } = usePwa()
const { pageShortLabel } = useZinePageLabels()
const { trackZineEvent, trackZineException } = useZineAnalytics()
const { add: addToast } = useZineToast()

const compact = ref(false)
let phoneLayout: MediaQueryList
function syncLayout() {
  compact.value = phoneLayout.matches
}

const isDownloadingHouse = ref(false)
const templatesBandRef = ref<HTMLElement | null>(null)
let templatesObserver: IntersectionObserver | null = null

function loadHomePreviewFonts() {
  if (document.head.querySelector('link[data-zine-fonts="editor"]')) {
    return
  }

  ensureFontStylesheet(HOME_PREVIEW_FONTS_STYLESHEET_HREF, 'home-preview')
}

onMounted(() => {
  phoneLayout = window.matchMedia('(max-width: 760px), (max-width: 960px) and (max-height: 520px)')
  syncLayout()
  phoneLayout.addEventListener('change', syncLayout)

  if (typeof IntersectionObserver === 'undefined' || !templatesBandRef.value) {
    loadHomePreviewFonts()
    return
  }

  templatesObserver = new IntersectionObserver(
    (entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) {
        return
      }

      loadHomePreviewFonts()
      templatesObserver?.disconnect()
      templatesObserver = null
    },
    { rootMargin: '200px 0px' }
  )
  templatesObserver.observe(templatesBandRef.value)
})

onBeforeUnmount(() => {
  phoneLayout.removeEventListener('change', syncLayout)
  templatesObserver?.disconnect()
  templatesObserver = null
})

const templateCards = computed(() =>
  SHOWCASE_TEMPLATES.map(({ id, categoryKey }) => {
    const template = getZineTemplate(id)!
    const coverStyle = getTemplatePageStyles(template)['front-cover']
    return {
      id: template.id,
      name: t(`editor.starters.items.${template.id}.name`),
      category: t(categoryKey),
      backgroundColor: coverStyle.backgroundColor,
      texture: coverStyle.texture,
      elements: buildPageLayoutElements(template.pages['front-cover'], t, { year: PREVIEW_YEAR }),
    }
  })
)

function faqAnswerParts(faq: (typeof FAQS)[number]) {
  const answer = t(`home.faq.items.${faq}.answer`, {
    pocketmod: POCKETMOD_TOKEN,
    bookbinder: BOOKBINDER_TOKEN,
  })
  return answer.split(new RegExp(`(${POCKETMOD_TOKEN}|${BOOKBINDER_TOKEN})`))
}

async function downloadHouseSheet() {
  if (isDownloadingHouse.value) return

  isDownloadingHouse.value = true
  const startedAt = Date.now()
  trackZineEvent('zine_pdf_export_started', {
    surface: 'home_page',
    input_method: 'house_zine',
    include_guides: true,
    safe_margins: true,
  })

  try {
    const state = createHouseZineState(buildHouseZineCopy(t, pageShortLabel))
    const { exportZinePdf } = await import('~/utils/export_pdf')
    await exportZinePdf(state, {
      filename: t('home.houseZine.pdfFilename'),
    })
    trackZineEvent('zine_pdf_export_succeeded', {
      surface: 'home_page',
      input_method: 'house_zine',
      duration_ms: Date.now() - startedAt,
    })
  } catch (error) {
    addToast({
      title: t('home.houseZine.downloadError'),
      color: 'error',
    })
    trackZineEvent('zine_pdf_export_failed', {
      surface: 'home_page',
      input_method: 'house_zine',
      duration_ms: Date.now() - startedAt,
    })
    trackZineException(error, {
      surface: 'home_page',
      input_method: 'house_zine',
    })
  } finally {
    isDownloadingHouse.value = false
  }
}
</script>

<template>
  <SeoHead
    route="home"
    :title="t('home.seo.title')"
    :social-title="`Fanzines | ${t('home.seo.title')}`"
    :description="t('home.seo.description')"
    :social-description="t('home.seo.socialDescription')"
    :image-alt="t('home.seo.imageAlt')"
  >
    <link
      rel="preload"
      as="image"
      :imagesrcset="HOUSE_ZINE_IMAGES.cover.srcset"
      :imagesizes="HOUSE_ZINE_SIZES.preview.photo"
      fetchpriority="high"
    />
  </SeoHead>

  <div class="home-page">
    <a class="skip-link" :href="`#${t('home.anchors.content')}`">{{ t('home.skip') }}</a>

    <SiteHeader active="home" :compact-home="compact" />

    <main :id="t('home.anchors.content')">
      <section :id="t('home.anchors.how')" class="mat-section" aria-labelledby="hero-title">
        <div class="mat-inner">
          <div class="mat-copy">
            <p class="mat-eyebrow">{{ t('home.hero.eyebrow') }}</p>
            <h1 id="hero-title" class="mat-title">
              <span v-for="line in toLines(t('home.hero.title'))" :key="line">{{ line }}</span>
            </h1>
            <p class="mat-lede">{{ t('home.hero.body') }}</p>

            <LocalizedLink to="editor" class="btn btn-accent mat-create">
              {{ t('home.hero.cta') }}
              <Icon name="i-lucide-arrow-right" aria-hidden="true" />
            </LocalizedLink>

            <details v-if="browserDraftDeadline" class="recovery-notice">
              <summary>
                <span>
                  {{ t('home.hero.recovery') }}
                  <time :datetime="new Date(browserDraftDeadline.raw).toISOString()">{{
                    browserDraftDeadline.formatted
                  }}</time>
                </span>
                <Icon name="i-lucide-chevron-down" aria-hidden="true" />
              </summary>
              <p>
                {{ t('home.hero.recoveryHelp') }}
                <LocalizedLink to="editor">{{ t('home.nav.editor') }}</LocalizedLink>
              </p>
            </details>

            <ClientOnly>
              <button
                v-if="canInstall && !compact"
                type="button"
                class="mat-install-link"
                @click="promptInstall"
              >
                <Icon class="mat-install-icon" name="i-lucide-download" aria-hidden="true" />
                {{ t('app.pwa.install') }}
              </button>
            </ClientOnly>
          </div>
          <HomeSample
            :compact="compact"
            :downloading="isDownloadingHouse"
            @download="downloadHouseSheet"
          />
        </div>
      </section>

      <section ref="templatesBandRef" class="templates-band" aria-labelledby="home-templates-title">
        <div class="band-inner">
          <div class="band-head">
            <h2 id="home-templates-title" class="section-title">
              <span v-for="line in toLines(t('home.templates.title'))" :key="line">{{ line }}</span>
            </h2>
            <LocalizedLink to="templates" class="section-link">
              {{ t('home.templates.allLink') }}
              <Icon class="section-link-icon" name="i-lucide-arrow-right" aria-hidden="true" />
            </LocalizedLink>
          </div>

          <div class="templates-row">
            <LocalizedLink
              v-for="card in templateCards"
              :key="card.id"
              to="editor"
              :qs="{ template: card.id }"
              class="tpl-card"
            >
              <div class="tpl-cover">
                <LayoutPreview
                  :elements="card.elements"
                  :background-color="card.backgroundColor"
                  :texture="card.texture"
                  defer-images
                />
              </div>
              <div class="tpl-meta">
                <span class="tpl-name">{{ card.name }}</span>
                <span class="tpl-cat">{{ card.category }}</span>
              </div>
            </LocalizedLink>
          </div>
        </div>
      </section>

      <!-- Act 3: Compact Editorial FAQ (keeps FAQPage JSON-LD aligned with visible copy) -->
      <section :id="t('home.anchors.faq')" class="faq-band" aria-labelledby="faq-title">
        <div class="band-inner faq-grid">
          <div class="faq-head">
            <p class="faq-eyebrow">{{ t('home.faq.sticker') }}</p>
            <h2 id="faq-title" class="section-title">
              <span v-for="line in toLines(t('home.faq.title'))" :key="line">{{ line }}</span>
            </h2>
            <LocalizedLink to="guide" class="faq-guide-link">
              {{ t('home.faq.guideLink') }}
              <Icon class="section-link-icon" name="i-lucide-arrow-right" aria-hidden="true" />
            </LocalizedLink>
          </div>

          <dl class="faq-list">
            <div v-for="(faq, index) in FAQS" :key="faq" class="faq-item">
              <dt class="faq-question">
                <span class="faq-num" aria-hidden="true">{{
                  String(index + 1).padStart(2, '0')
                }}</span>
                <span>{{ t(`home.faq.items.${faq}.question`) }}</span>
              </dt>
              <dd class="faq-answer">
                <template v-for="(part, partIndex) in faqAnswerParts(faq)" :key="partIndex">
                  <a
                    v-if="part === POCKETMOD_TOKEN"
                    href="https://pocketmod.com/"
                    target="_blank"
                    rel="noopener"
                    >PocketMod</a
                  >
                  <a
                    v-else-if="part === BOOKBINDER_TOKEN"
                    href="https://momijizukamori.github.io/bookbinder-js/"
                    target="_blank"
                    rel="noopener"
                    >Bookbinder JS</a
                  >
                  <template v-else>{{ part }}</template>
                </template>
                <LocalizedLink v-if="faq === 'plans'" class="faq-plans" to="pro">
                  {{ t('home.faq.items.plans.link') }}
                </LocalizedLink>
              </dd>
            </div>
          </dl>
        </div>
      </section>

      <section :id="t('home.anchors.print')" class="closing-band" aria-labelledby="cta-title">
        <div class="band-inner closing-grid">
          <figure class="closing-photo">
            <img
              :src="HOUSE_ZINE_CLOSING_MARKET.src"
              :srcset="HOUSE_ZINE_CLOSING_MARKET.srcset"
              :sizes="HOUSE_ZINE_CLOSING_MARKET.sizes"
              :alt="t('home.cta.photoAlt')"
              :width="HOUSE_ZINE_CLOSING_MARKET.width"
              :height="HOUSE_ZINE_CLOSING_MARKET.height"
              loading="lazy"
              decoding="async"
            />
          </figure>

          <div class="closing-copy">
            <h2 id="cta-title" class="section-title">
              {{ t('home.cta.title') }}
            </h2>
            <p class="closing-lede">
              {{ t('home.cta.lede') }}
            </p>
            <div class="closing-actions">
              <LocalizedLink to="editor" class="btn btn-accent btn-lg">
                {{ t('home.cta.button') }}
              </LocalizedLink>
              <button
                type="button"
                class="btn btn-outline-ink btn-lg"
                :disabled="isDownloadingHouse"
                @click="downloadHouseSheet"
              >
                <Icon
                  v-if="isDownloadingHouse"
                  class="btn-icon spinning"
                  name="i-lucide-loader-circle"
                  aria-hidden="true"
                />
                {{ isDownloadingHouse ? t('home.hero.printingSheet') : t('home.hero.printSheet') }}
              </button>
            </div>
          </div>
        </div>
      </section>
    </main>

    <SiteFooter />
  </div>
</template>

<style scoped>
.home-page {
  display: flex;
  min-height: 100dvh;
  flex-direction: column;
  overflow-x: clip;
  background: var(--mc-bg);
  color: var(--mc-ink);
  font-family: var(--mc-font-ui);
}

.home-page a:focus-visible,
.home-page button:focus-visible {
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

/* Buttons */

.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 13px 20px;
  border: 1px solid transparent;
  border-radius: 4px;
  font-family: var(--mc-font-ui);
  font-size: 15px;
  font-weight: 600;
  line-height: 1.2;
  cursor: pointer;
  transition:
    background 160ms ease,
    border-color 160ms ease,
    color 160ms ease,
    opacity 160ms ease;
}

.btn:disabled {
  opacity: 0.65;
  cursor: default;
}

.btn-lg {
  padding: 14px 22px;
  font-size: 16px;
}

.btn-accent {
  background: var(--mc-accent);
  color: var(--mc-ink);
}

.btn-accent:hover:not(:disabled) {
  background: var(--mc-accent-hover);
}

.btn-outline-ink {
  border-color: var(--mc-ink);
  background: transparent;
  color: var(--mc-ink);
}

.btn-outline-ink:hover:not(:disabled) {
  background: var(--mc-ink);
  color: #ffffff;
}

.btn-icon {
  width: 16px;
  height: 16px;
}

.spinning {
  animation: spin 900ms linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

.mat-section {
  --mc-mat-muted: #bad0c6;
  --grid:
    linear-gradient(to right, rgb(255 255 255 / 4.5%) 1px, transparent 1px),
    linear-gradient(to bottom, rgb(255 255 255 / 4.5%) 1px, transparent 1px);
  background-color: var(--mc-mat);
  background-image: var(--grid);
  background-size: 48px 48px;
  color: var(--mc-mat-text);
}

.mat-inner {
  display: grid;
  grid-template-columns: 37.5% 58%;
  justify-content: space-between;
  align-items: center;
  width: min(90%, 1296px);
  min-height: clamp(510px, min(57.78vw, 100svh - 68px), 832px);
  margin-inline: auto;
  padding-block: clamp(20px, 3vw, 40px);
}

.mat-inner:has(.expanded) {
  grid-template-columns: minmax(0, 1fr);
  padding-block: 10px;
}
.mat-inner:has(.expanded) .mat-copy {
  display: none;
}

.mat-copy {
  padding-bottom: 2vw;
}

.mat-eyebrow {
  color: var(--mc-mat-muted);
  font: 500 clamp(12px, 0.96vw, 14px)/1.4 var(--mc-font-mono);
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.mat-title {
  margin-top: clamp(12px, 1.65vw, 24px);
  font: 700 clamp(38px, 5.08vw, 73px)/1 var(--mc-font-display);
  letter-spacing: -0.025em;
}

.mat-title span {
  display: block;
}

.mat-lede {
  max-width: 21em;
  margin-top: clamp(15px, 1.85vw, 27px);
  font-size: clamp(16px, 1.4vw, 20px);
  line-height: 1.45;
  text-wrap: pretty;
  color: #dbe8e1;
}

.mat-create {
  margin-top: clamp(18px, 2vw, 29px);
  min-height: clamp(48px, 4vw, 58px);
  padding-inline: clamp(20px, 1.8vw, 26px);
  gap: 16px;
  font-size: clamp(16px, 1.32vw, 19px);
}

.mat-create svg {
  width: 1.1em;
  height: 1.1em;
}

.recovery-notice {
  font-size: clamp(13px, 1vw, 14px);
  color: var(--mc-mat-muted);
  margin-top: 6px;
  line-height: 1.4;
}

.recovery-notice summary {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  list-style: none;
  min-height: 44px;
  cursor: pointer;
}

.recovery-notice summary::-webkit-details-marker {
  display: none;
}

.recovery-notice time {
  display: inline-block;
}

.recovery-notice summary svg {
  width: 14px;
  height: 14px;
  flex: none;
}

.recovery-notice[open] svg {
  transform: rotate(180deg);
}

.recovery-notice p {
  max-width: 27em;
  color: var(--mc-mat-text);
  padding-bottom: 8px;
}

.recovery-notice a {
  text-decoration: underline;
}

.mat-install-link {
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: 44px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--mc-mat-muted);
  font-size: 14px;
  cursor: pointer;
}

.mat-install-icon {
  width: 14px;
  height: 14px;
}

@media (min-width: 961px) and (min-aspect-ratio: 5/3) {
  .mat-inner {
    padding-block: 14px;
  }
}

@media (max-width: 760px), (max-width: 960px) and (max-height: 520px) {
  .mat-section {
    background-size: 32px 32px;
  }

  .mat-inner {
    max-width: 480px;
    min-height: min(100svh - 58px, 960px);
    align-content: center;
    grid-template-columns: minmax(0, 1fr);
    gap: 14px;
    padding-block: 26px 18px;
  }

  .mat-copy {
    padding: 0;
  }

  .mat-title {
    font-size: clamp(38px, 12vw, 56px);
    line-height: 0.98;
    margin-top: 11px;
  }

  .mat-lede {
    margin-top: 14px;
    font-size: clamp(15px, 4.36vw, 18px);
    line-height: 1.35;
    text-wrap: balance;
  }

  .mat-create {
    display: flex;
    margin-top: 19px;
    min-height: 52px;
    font-size: 17px;
  }

  .recovery-notice {
    margin-top: 3px;
  }
}

/* Shared Below-the-Fold Bands */

.band-inner {
  max-width: 1440px;
  margin-inline: auto;
  padding-inline: 48px;
}

.section-title {
  margin: 0;
  color: var(--mc-ink);
  font-family: var(--mc-font-display);
  font-size: clamp(2.1rem, 3.35vw, 3rem);
  font-weight: 700;
  letter-spacing: -0.025em;
  line-height: 1.05;
}

.section-title span {
  display: block;
}

/* Act 2: Templates Showcase */

.templates-band {
  padding-block: 96px;
  background: var(--mc-bg);
}

.band-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 24px;
  margin-bottom: 48px;
}

.section-link {
  display: inline-flex;
  flex: none;
  min-height: 44px;
  align-items: center;
  gap: 6px;
  color: var(--mc-ink);
  font-size: 16px;
  font-weight: 600;
  transition: color 160ms ease;
}

.section-link:hover {
  color: var(--mc-accent);
}

.section-link-icon {
  width: 17px;
  height: 17px;
}

.templates-row {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 32px;
}

.tpl-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
  color: var(--mc-ink);
}

.tpl-cover {
  position: relative;
  aspect-ratio: 74.25 / 105;
  overflow: hidden;
  border: 1px solid rgb(21 23 22 / 8%);
  background: #ffffff;
  box-shadow: 0 12px 28px rgb(21 23 22 / 8%);
  transition:
    transform 180ms ease,
    box-shadow 180ms ease;
}

.tpl-card:hover .tpl-cover {
  transform: translateY(-4px);
  box-shadow: 0 18px 36px rgb(21 23 22 / 14%);
}

.tpl-meta {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
}

.tpl-name {
  font-size: 16px;
  font-weight: 600;
  line-height: 1.3;
}

.tpl-cat {
  color: var(--mc-muted);
  font-family: var(--mc-font-mono);
  font-size: 12px;
}

/* Act 3: Editorial FAQ */

.faq-band {
  padding-block: 88px;
  border-top: 1px solid var(--mc-line);
  background: var(--mc-bg);
}

.faq-grid {
  display: grid;
  grid-template-columns: 344px minmax(0, 1fr);
  gap: 48px;
  align-items: start;
}

.faq-head {
  position: sticky;
  top: 32px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.faq-eyebrow {
  margin: 0;
  color: var(--mc-muted);
  font-family: var(--mc-font-mono);
  font-size: 12px;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.faq-guide-link {
  display: inline-flex;
  min-height: 44px;
  align-items: center;
  gap: 6px;
  margin-top: 8px;
  color: var(--mc-ink);
  font-size: 15px;
  font-weight: 600;
  transition: color 160ms ease;
}

.faq-guide-link:hover {
  color: var(--mc-accent);
}

.faq-list {
  display: flex;
  flex-direction: column;
}

.faq-item {
  display: grid;
  grid-template-columns: minmax(0, 0.95fr) minmax(0, 1.25fr);
  gap: 12px 32px;
  padding-block: 24px;
  border-top: 1px solid var(--mc-line);
}

.faq-item:last-child {
  border-bottom: 1px solid var(--mc-line);
}

.faq-question {
  display: flex;
  align-items: baseline;
  gap: 12px;
  color: var(--mc-ink);
  font-size: 16px;
  font-weight: 600;
  line-height: 1.4;
}

.faq-num {
  flex: none;
  color: var(--mc-accent);
  font-family: var(--mc-font-mono);
  font-size: 12px;
}

.faq-answer {
  margin: 0;
  color: var(--mc-muted);
  font-size: 15px;
  line-height: 1.6;
}

.faq-answer a {
  color: var(--mc-ink);
  font-weight: 500;
  text-decoration: underline;
  text-underline-offset: 3px;
}

.faq-plans {
  display: block;
  width: fit-content;
  margin-top: 4px;
}

.faq-answer a:hover {
  color: var(--mc-accent);
}

/* Act 4: Closing Band */

.closing-band {
  padding-block: 88px;
  background: var(--mc-surface);
}

.closing-grid {
  display: grid;
  grid-template-columns: minmax(0, 520px) minmax(0, 1fr);
  align-items: center;
  gap: 64px;
}

.closing-photo {
  overflow: hidden;
  aspect-ratio: 520 / 360;
  background: var(--mc-line);
}

.closing-photo img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.closing-copy {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 20px;
}

.closing-lede {
  max-width: 520px;
  margin: 0;
  color: var(--mc-ink);
  font-size: 18px;
  line-height: 1.5;
}

.closing-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  padding-top: 8px;
}

/* Responsive */

@media (max-width: 1120px) {
  .band-inner {
    padding-inline: 28px;
  }

  .templates-row {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 24px;
  }

  .faq-grid {
    grid-template-columns: minmax(0, 1fr);
    gap: 32px;
  }

  .faq-head {
    position: static;
  }

  .closing-grid {
    grid-template-columns: minmax(0, 1fr);
    gap: 36px;
  }
}

@media (max-width: 760px) {
  .band-inner {
    padding-inline: 18px;
  }

  .templates-band {
    padding-block: 64px;
  }

  .band-head {
    flex-direction: column;
    align-items: flex-start;
    margin-bottom: 32px;
  }

  .templates-row {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 18px;
  }

  .faq-band {
    padding-block: 64px;
  }

  .faq-item {
    grid-template-columns: minmax(0, 1fr);
    gap: 8px;
  }

  .closing-band {
    padding-block: 64px;
  }

  .closing-lede {
    font-size: 16px;
  }
}

@media (max-width: 480px) {
  .templates-row {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
