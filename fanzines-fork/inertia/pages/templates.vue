<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from '~/composables/use_i18n'
import { useZineAnalytics } from '~/composables/use_zine_analytics'
import { useZinePageLabels } from '~/composables/use_zine_page_labels'
import FanzinesLayout from '~/layouts/fanzines.vue'
import SeoHead from '~/components/seo_head.vue'
import SiteHeader from '~/components/site_header.vue'
import SiteFooter from '~/components/site_footer.vue'
import LocalizedLink from '~/components/localized_link.vue'
import HouseZinePage, { type HousePageNumber } from '~/components/house_zine_page.vue'
import SheetImpositionDiagram from '~/components/sheet_imposition_diagram.vue'
import LayoutPreview from '~/components/zine/layout_preview.vue'
import Icon from '~/components/ui/icon.vue'
import { PAGE_IDS, type PageId, type PageTexture } from '~/types/zine'
import { PAPER_COLOR_NAMES } from '~/utils/page_background'
import { buildPageLayoutElements } from '~/utils/page_layouts'
import { toLines } from '~/utils/text_lines'
import { EDITOR_FONTS_STYLESHEET_HREF, ensureFontStylesheet } from '~/utils/zine_fonts'
import {
  ZINE_TEMPLATES,
  createBlankTemplateState,
  getTemplatePageStyles,
  type ZineTemplateId,
} from '~/utils/zine_templates'

defineOptions({ layout: FanzinesLayout })

type SpreadView = 'cover' | 'interior' | 'back'
type TemplateCategory = 'all' | 'photo' | 'text' | 'collage' | 'drawing' | 'utility'

const CATEGORY_TABS: readonly TemplateCategory[] = [
  'all',
  'photo',
  'text',
  'collage',
  'drawing',
  'utility',
]

const TEMPLATE_CATEGORIES: Record<ZineTemplateId, readonly Exclude<TemplateCategory, 'all'>[]> = {
  'photo-zine': ['photo'],
  'pocket-planner': ['utility', 'text'],
  'kids-zine': ['drawing'],
  'mini-comic': ['drawing'],
  'poetry-essay': ['text'],
  'collage-punk': ['collage'],
  'recipe-zine': ['text', 'photo'],
  'manifesto': ['text'],
  'field-notebook': ['collage', 'photo'],
}

const SPREAD_PAIRS: Record<SpreadView, readonly [PageId, PageId]> = {
  cover: ['front-cover', 'p1'],
  interior: ['p2', 'p3'],
  back: ['p6', 'back-cover'],
}

const SPREAD_TABS: ReadonlyArray<{ id: SpreadView; labelKey: string }> = [
  { id: 'cover', labelKey: 'templates.gallery.previewCover' },
  { id: 'interior', labelKey: 'templates.gallery.previewInterior' },
  { id: 'back', labelKey: 'templates.gallery.previewBack' },
]

const FEATURED_HOUSE_PAGES: readonly HousePageNumber[] = [1, 6, 7, 8]
const PRINT_STEPS = ['print', 'cut', 'fold'] as const
const PREVIEW_YEAR = new Date().getUTCFullYear()

const { t } = useI18n()
const { pageLabel } = useZinePageLabels()
const { trackZineEvent, trackZineException } = useZineAnalytics()

const activeCategory = ref<TemplateCategory>('all')
const activeSpreadByTemplate = ref<Record<string, SpreadView>>({})
const isDownloadingBlank = ref(false)
const blankDownloadFailed = ref(false)

onMounted(() => {
  ensureFontStylesheet(EDITOR_FONTS_STYLESHEET_HREF, 'editor')
})

function activeSpreadFor(templateId: ZineTemplateId): SpreadView {
  return activeSpreadByTemplate.value[templateId] ?? 'cover'
}

function setSpreadFor(templateId: ZineTemplateId, view: SpreadView) {
  activeSpreadByTemplate.value = {
    ...activeSpreadByTemplate.value,
    [templateId]: view,
  }
}

function describePaper(backgroundColor: string, texture: PageTexture): string {
  const colorKey =
    PAPER_COLOR_NAMES[backgroundColor.toLowerCase() as keyof typeof PAPER_COLOR_NAMES]
  const colorLabel = colorKey ? t(`editor.page.colors.${colorKey}`) : backgroundColor

  if (texture === 'none') {
    return colorLabel
  }

  return `${colorLabel} · ${t(`editor.page.textures.${texture}`)}`
}

const starterCards = computed(() =>
  ZINE_TEMPLATES.filter((template) => {
    if (activeCategory.value === 'all') return true
    return TEMPLATE_CATEGORIES[template.id].includes(activeCategory.value)
  }).map((template) => {
    const spreadView = activeSpreadFor(template.id)
    const [leftPageId, rightPageId] = SPREAD_PAIRS[spreadView]
    const pageStyles = getTemplatePageStyles(template)
    const leftStyle = pageStyles[leftPageId]
    const rightStyle = pageStyles[rightPageId]
    const primaryCategory = TEMPLATE_CATEGORIES[template.id][0]

    return {
      id: template.id,
      name: t(`editor.starters.items.${template.id}.name`),
      categoryLabel: t(`templates.filters.${primaryCategory}`),
      description: t(`templates.items.${template.id}.description`),
      backgroundColor: template.pageStyle.backgroundColor,
      leftBackgroundColor: leftStyle.backgroundColor,
      leftTexture: leftStyle.texture,
      rightBackgroundColor: rightStyle.backgroundColor,
      rightTexture: rightStyle.texture,
      paperSummary: describePaper(template.pageStyle.backgroundColor, template.pageStyle.texture),
      spreadView,
      leftPageLabel: pageLabel(leftPageId),
      rightPageLabel: pageLabel(rightPageId),
      leftElements: buildPageLayoutElements(template.pages[leftPageId], t, { year: PREVIEW_YEAR }),
      rightElements: buildPageLayoutElements(template.pages[rightPageId], t, {
        year: PREVIEW_YEAR,
      }),
    }
  })
)

async function downloadBlankTemplate() {
  if (isDownloadingBlank.value) return

  isDownloadingBlank.value = true
  blankDownloadFailed.value = false

  const startedAt = Date.now()
  trackZineEvent('zine_pdf_export_started', {
    surface: 'templates_page',
    input_method: 'blank_template',
    include_guides: true,
    safe_margins: true,
  })

  try {
    const labels = PAGE_IDS.reduce(
      (acc, pageId) => {
        acc[pageId] = pageLabel(pageId)
        return acc
      },
      {} as Record<PageId, string>
    )
    const blankState = createBlankTemplateState({
      labels,
      topHint: t('templates.printable.pdfPanelHint'),
    })
    const { exportZinePdf } = await import('~/utils/export_pdf')
    await exportZinePdf(blankState, {
      filename: t('templates.printable.pdfFilename'),
    })

    trackZineEvent('zine_pdf_export_succeeded', {
      surface: 'templates_page',
      input_method: 'blank_template',
      duration_ms: Date.now() - startedAt,
    })
  } catch (error) {
    blankDownloadFailed.value = true
    trackZineEvent('zine_pdf_export_failed', {
      surface: 'templates_page',
      input_method: 'blank_template',
      duration_ms: Date.now() - startedAt,
    })
    trackZineException(error, {
      surface: 'templates_page',
      input_method: 'blank_template',
    })
  } finally {
    isDownloadingBlank.value = false
  }
}
</script>

<template>
  <SeoHead
    route="templates"
    :title="t('templates.seo.title')"
    :social-title="`${t('templates.seo.title')} | Fanzines`"
    :description="t('templates.seo.description')"
    :social-description="t('templates.seo.socialDescription')"
    :image-alt="t('templates.seo.imageAlt')"
  />

  <div class="templates-page">
    <a class="skip-link" :href="`#${t('templates.anchors.content')}`">{{ t('home.skip') }}</a>

    <SiteHeader active="templates" :how-href="`#${t('templates.anchors.printable')}`" />

    <main :id="t('templates.anchors.content')">
      <section class="page-head">
        <div class="band-inner">
          <div class="head-row">
            <h1 class="page-title">{{ t('templates.hero.title') }}</h1>
            <p class="page-note">{{ t('templates.hero.lede') }}</p>
          </div>

          <div class="filter-bar">
            <div class="filter-tabs" role="group" :aria-label="t('templates.filters.label')">
              <button
                v-for="category in CATEGORY_TABS"
                :key="category"
                type="button"
                class="filter-tab"
                :class="{ 'is-active': activeCategory === category }"
                :aria-pressed="activeCategory === category"
                :data-testid="`filter-tab-${category}`"
                @click="activeCategory = category"
              >
                {{ t(`templates.filters.${category}`) }}
              </button>
            </div>

            <div class="filter-meta">
              <span class="format-label">{{ t('templates.filters.formatLabel') }}</span>
              <span class="format-value">{{ t('templates.filters.formatValue') }}</span>
              <a class="blank-jump" :href="`#${t('templates.anchors.printable')}`">
                <Icon class="blank-jump-icon" name="i-lucide-file-down" aria-hidden="true" />
                {{ t('templates.hero.secondaryCta') }}
              </a>
            </div>
          </div>
        </div>
      </section>

      <section
        v-if="activeCategory === 'all'"
        class="featured-band"
        aria-labelledby="featured-title"
      >
        <div class="band-inner">
          <div class="featured-mat">
            <div class="featured-copy">
              <p class="featured-eyebrow">{{ t('templates.featured.eyebrow') }}</p>
              <h2 id="featured-title" class="featured-title">
                {{ t('templates.featured.title') }}
              </h2>
              <p class="featured-body">
                {{ t('templates.featured.body') }}
              </p>
              <div class="featured-actions">
                <LocalizedLink to="editor" :qs="{ template: 'house' }" class="btn btn-accent">
                  {{ t('templates.featured.cta') }}
                  <Icon class="btn-icon" name="i-lucide-arrow-right" aria-hidden="true" />
                </LocalizedLink>
              </div>
            </div>

            <div class="featured-pages" aria-hidden="true">
              <div
                v-for="pageNum in FEATURED_HOUSE_PAGES"
                :key="`featured-${pageNum}`"
                class="featured-page-slot"
              >
                <HouseZinePage :page-number="pageNum" size="featured" />
              </div>
            </div>
          </div>
        </div>
      </section>

      <section
        :id="t('templates.anchors.gallery')"
        class="gallery-band"
        :aria-label="t('templates.gallery.eyebrow')"
      >
        <div class="band-inner">
          <div class="templates-grid">
            <LocalizedLink
              v-if="activeCategory === 'all'"
              to="editor"
              :qs="{ draft: 'new' }"
              class="blank-card"
              data-testid="template-card-blank"
            >
              <div class="blank-stage">
                <Icon class="blank-plus" name="i-lucide-plus" aria-hidden="true" />
                <span class="blank-prompt">{{ t('templates.blankCard.prompt') }}</span>
              </div>
              <div class="card-head-row">
                <h2 class="card-title">{{ t('templates.blankCard.title') }}</h2>
                <span class="card-cat">{{ t('templates.blankCard.meta') }}</span>
              </div>
              <p class="card-description">{{ t('templates.blankCard.description') }}</p>
            </LocalizedLink>

            <article
              v-for="starter in starterCards"
              :key="starter.id"
              class="template-card"
              :data-testid="`template-card-${starter.id}`"
            >
              <div class="card-stage">
                <div class="spread-frame" aria-hidden="true">
                  <div class="spread-page">
                    <LayoutPreview
                      :elements="starter.leftElements"
                      :background-color="starter.leftBackgroundColor"
                      :texture="starter.leftTexture"
                      defer-images
                    />
                    <span class="spread-page-label">{{ starter.leftPageLabel }}</span>
                  </div>
                  <div class="spread-page">
                    <LayoutPreview
                      :elements="starter.rightElements"
                      :background-color="starter.rightBackgroundColor"
                      :texture="starter.rightTexture"
                      defer-images
                    />
                    <span class="spread-page-label">{{ starter.rightPageLabel }}</span>
                  </div>
                </div>

                <div
                  class="spread-tabs"
                  role="group"
                  :aria-label="t('templates.gallery.previewTabsLabel', { template: starter.name })"
                >
                  <button
                    v-for="tab in SPREAD_TABS"
                    :key="tab.id"
                    type="button"
                    class="spread-tab"
                    :class="{ 'is-active': starter.spreadView === tab.id }"
                    :aria-pressed="starter.spreadView === tab.id"
                    @click="setSpreadFor(starter.id, tab.id)"
                  >
                    {{ t(tab.labelKey) }}
                  </button>
                </div>
              </div>

              <div class="card-body">
                <div class="card-head-row">
                  <h2 class="card-title">{{ starter.name }}</h2>
                  <span class="card-cat">{{ starter.categoryLabel }}</span>
                </div>

                <p class="card-description">{{ starter.description }}</p>

                <div class="card-footer">
                  <span class="paper-meta">
                    <span
                      class="paper-dot"
                      :style="{ backgroundColor: starter.backgroundColor }"
                      aria-hidden="true"
                    />
                    {{ starter.paperSummary }}
                  </span>

                  <LocalizedLink
                    to="editor"
                    :qs="{ template: starter.id }"
                    class="card-cta"
                    :aria-label="t('templates.gallery.useTemplateAria', { template: starter.name })"
                  >
                    {{ t('templates.gallery.useTemplate') }}
                    <Icon class="card-cta-icon" name="i-lucide-arrow-right" aria-hidden="true" />
                  </LocalizedLink>
                </div>
              </div>
            </article>
          </div>
        </div>
      </section>

      <section
        :id="t('templates.anchors.printable')"
        class="printable-band"
        aria-labelledby="printable-title"
      >
        <div class="band-inner printable-grid">
          <div class="printable-copy">
            <p class="printable-eyebrow">{{ t('templates.printable.eyebrow') }}</p>
            <h2 id="printable-title" class="section-title">
              <span v-for="line in toLines(t('templates.printable.title'))" :key="line">{{
                line
              }}</span>
            </h2>
            <p class="printable-intro">{{ t('templates.printable.intro') }}</p>
            <p class="printable-note">{{ t('templates.printable.note') }}</p>

            <div class="printable-actions">
              <button
                type="button"
                class="btn btn-accent btn-lg"
                :disabled="isDownloadingBlank"
                @click="downloadBlankTemplate"
              >
                <Icon
                  class="btn-icon"
                  :class="{ spinning: isDownloadingBlank }"
                  :name="isDownloadingBlank ? 'i-lucide-loader-circle' : 'i-lucide-download'"
                  aria-hidden="true"
                />
                {{
                  isDownloadingBlank
                    ? t('templates.printable.downloading')
                    : t('templates.printable.downloadCta')
                }}
              </button>

              <LocalizedLink to="editor" :qs="{ draft: 'new' }" class="btn btn-outline-ink btn-lg">
                {{ t('templates.printable.openEditorCta') }}
              </LocalizedLink>
            </div>

            <p v-if="blankDownloadFailed" class="download-error" role="alert">
              {{ t('templates.printable.downloadError') }}
            </p>

            <ol class="print-steps">
              <li v-for="(step, index) in PRINT_STEPS" :key="step" class="print-step">
                <span class="step-num" aria-hidden="true">{{
                  String(index + 1).padStart(2, '0')
                }}</span>
                <div class="step-copy">
                  <h3 class="step-title">{{ t(`templates.printable.steps.${step}.title`) }}</h3>
                  <p class="step-text">{{ t(`templates.printable.steps.${step}.text`) }}</p>
                </div>
              </li>
            </ol>

            <LocalizedLink to="guide" class="printable-guide-link">
              {{ t('templates.printable.guideLink') }}
              <Icon class="btn-icon" name="i-lucide-arrow-right" aria-hidden="true" />
            </LocalizedLink>
          </div>

          <figure class="sheet-card">
            <figcaption class="sheet-label">{{ t('templates.printable.sheetLabel') }}</figcaption>
            <SheetImpositionDiagram :aria-label="t('templates.printable.sheetAlt')" />
            <p class="sheet-note">
              <Icon class="sheet-note-icon" name="i-lucide-scissors" aria-hidden="true" />
              {{ t('templates.printable.sheetNote') }}
            </p>
          </figure>
        </div>
      </section>
    </main>

    <SiteFooter />
  </div>
</template>

<style scoped>
.templates-page {
  display: flex;
  min-height: 100dvh;
  flex-direction: column;
  overflow-x: clip;
  background: var(--mc-bg);
  color: var(--mc-ink);
  font-family: var(--mc-font-ui);
}

.templates-page a:focus-visible,
.templates-page button:focus-visible {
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
  font-size: 15px;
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
  flex: none;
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

/* Page Head + Filters */

.page-head {
  padding-top: 64px;
  background: var(--mc-bg);
}

.head-row {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 32px;
  margin-bottom: 28px;
}

.page-title {
  max-width: 18ch;
  margin: 0;
  color: var(--mc-ink);
  font-family: var(--mc-font-display);
  font-size: clamp(2.15rem, 3.6vw, 3.15rem);
  font-weight: 700;
  letter-spacing: -0.03em;
  line-height: 1.04;
  text-wrap: balance;
}

.page-note {
  max-width: 440px;
  margin: 0;
  color: var(--mc-muted);
  font-size: 16px;
  line-height: 1.5;
}

.filter-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 16px 24px;
  border-bottom: 1px solid var(--mc-line);
}

.filter-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 24px;
}

.filter-tab {
  position: relative;
  padding: 14px 0;
  border: 0;
  border-bottom: 2px solid transparent;
  margin-bottom: -1px;
  background: transparent;
  color: var(--mc-muted);
  font-size: 15px;
  font-weight: 400;
  cursor: pointer;
  transition:
    color 150ms ease,
    border-color 150ms ease;
}

.filter-tab:hover {
  color: var(--mc-ink);
}

.filter-tab.is-active {
  border-bottom-color: var(--mc-ink);
  color: var(--mc-ink);
  font-weight: 600;
}

.filter-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 16px;
  padding-bottom: 10px;
  font-size: 14px;
}

.format-label {
  color: var(--mc-muted);
}

.format-value {
  color: var(--mc-ink);
  font-weight: 600;
}

.blank-jump {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding-left: 16px;
  border-left: 1px solid var(--mc-line);
  color: var(--mc-ink);
  font-weight: 600;
  transition: color 150ms ease;
}

.blank-jump:hover {
  color: var(--mc-accent);
}

.blank-jump-icon {
  width: 15px;
  height: 15px;
}

/* Featured Cutting-Mat Banner */

.featured-band {
  padding-top: 40px;
}

.featured-mat {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.55fr);
  align-items: center;
  gap: 48px;
  padding: 40px;
  background-color: var(--mc-mat);
  background-image:
    linear-gradient(to right, rgb(255 255 255 / 4.5%) 1px, transparent 1px),
    linear-gradient(to bottom, rgb(255 255 255 / 4.5%) 1px, transparent 1px);
  background-size: 48px 48px;
  color: var(--mc-mat-text);
}

.featured-copy {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 16px;
}

.featured-eyebrow {
  margin: 0;
  color: var(--mc-mat-muted);
  font-family: var(--mc-font-mono);
  font-size: 12px;
  letter-spacing: 0.05em;
  text-transform: uppercase;
}

.featured-title {
  margin: 0;
  color: var(--mc-mat-text);
  font-family: var(--mc-font-display);
  font-size: clamp(1.85rem, 2.8vw, 2.5rem);
  font-weight: 700;
  letter-spacing: -0.025em;
  line-height: 1.05;
}

.featured-body {
  margin: 0;
  color: var(--mc-mat-text);
  font-size: 16px;
  line-height: 1.5;
  opacity: 0.92;
}

.featured-actions {
  padding-top: 8px;
}

.featured-pages {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px;
}

.featured-page-slot {
  position: relative;
  aspect-ratio: 74.25 / 105;
  overflow: hidden;
  box-shadow: 0 16px 32px rgb(8 20 16 / 38%);
}

.featured-page-slot > * {
  position: absolute;
  inset: 0;
}

/* Gallery Grid */

.gallery-band {
  padding-block: 56px 96px;
}

.templates-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 36px 28px;
}

/* Blank Starter Card */

.blank-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
  color: var(--mc-ink);
}

.blank-stage {
  display: flex;
  flex: 1;
  min-height: 280px;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 28px;
  border: 1.5px dashed var(--mc-muted);
  background: var(--mc-bg);
  transition:
    border-color 160ms ease,
    background 160ms ease;
}

.blank-card:hover .blank-stage {
  border-color: var(--mc-accent);
  background: var(--mc-surface);
}

.blank-plus {
  width: 28px;
  height: 28px;
  color: var(--mc-ink);
}

.blank-prompt {
  font-size: 15px;
  font-weight: 600;
  color: var(--mc-ink);
}

/* Template Card */

.template-card {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.card-stage {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 18px;
  border: 1px solid var(--mc-line);
  background: var(--mc-surface);
}

.spread-frame {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.spread-page {
  position: relative;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border: 1px solid rgb(21 23 22 / 10%);
  background: #ffffff;
  box-shadow: 0 8px 20px rgb(21 23 22 / 8%);
}

.spread-page-label {
  display: block;
  padding: 5px 6px;
  border-top: 1px solid var(--mc-line);
  background: #ffffff;
  color: var(--mc-muted);
  font-family: var(--mc-font-mono);
  font-size: 11px;
  line-height: 1.2;
  text-align: center;
}

.spread-tabs {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 4px;
  padding: 3px;
  border: 1px solid var(--mc-line);
  border-radius: 4px;
  background: var(--mc-bg);
}

.spread-tab {
  padding: 6px 6px;
  border: 0;
  border-radius: 3px;
  background: transparent;
  color: var(--mc-muted);
  font-size: 12px;
  font-weight: 500;
  line-height: 1.2;
  cursor: pointer;
  transition:
    background 140ms ease,
    color 140ms ease;
}

.spread-tab:hover {
  color: var(--mc-ink);
}

.spread-tab.is-active {
  background: var(--mc-ink);
  color: #ffffff;
  font-weight: 600;
}

.card-body {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 10px;
}

.card-head-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
}

.card-title {
  margin: 0;
  color: var(--mc-ink);
  font-size: 17px;
  font-weight: 600;
  line-height: 1.25;
}

.card-cat {
  flex: none;
  color: var(--mc-muted);
  font-family: var(--mc-font-mono);
  font-size: 12px;
}

.card-description {
  margin: 0;
  color: var(--mc-muted);
  font-size: 14px;
  line-height: 1.5;
}

.card-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: auto;
  padding-top: 10px;
  border-top: 1px solid var(--mc-line);
}

.paper-meta {
  display: inline-flex;
  min-width: 0;
  align-items: center;
  gap: 7px;
  color: var(--mc-muted);
  font-family: var(--mc-font-mono);
  font-size: 11px;
  line-height: 1.3;
}

.paper-dot {
  flex: none;
  width: 10px;
  height: 10px;
  border: 1px solid rgb(21 23 22 / 22%);
  border-radius: 50%;
}

.card-cta {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 5px;
  color: var(--mc-ink);
  font-size: 14px;
  font-weight: 600;
  transition: color 150ms ease;
}

.card-cta:hover {
  color: var(--mc-accent);
}

.card-cta-icon {
  width: 15px;
  height: 15px;
}

/* Printable Blank A4 Section */

.printable-band {
  padding-block: 88px;
  border-top: 1px solid var(--mc-line);
  background: var(--mc-surface);
}

.printable-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.05fr) minmax(0, 0.95fr);
  align-items: start;
  gap: 56px;
}

.printable-copy {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 18px;
}

.printable-eyebrow {
  margin: 0;
  color: var(--mc-muted);
  font-family: var(--mc-font-mono);
  font-size: 12px;
  letter-spacing: 0.05em;
  text-transform: uppercase;
}

.section-title {
  margin: 0;
  color: var(--mc-ink);
  font-family: var(--mc-font-display);
  font-size: clamp(2rem, 3.2vw, 2.85rem);
  font-weight: 700;
  letter-spacing: -0.025em;
  line-height: 1.05;
}

.section-title span {
  display: block;
}

.printable-intro {
  margin: 0;
  color: var(--mc-ink);
  font-size: 17px;
  line-height: 1.55;
}

.printable-note {
  margin: 0;
  color: var(--mc-muted);
  font-size: 15px;
  line-height: 1.55;
}

.printable-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  padding-top: 6px;
}

.download-error {
  margin: 0;
  color: var(--mc-accent-hover);
  font-size: 14px;
  font-weight: 600;
}

.print-steps {
  display: flex;
  width: 100%;
  flex-direction: column;
  margin-top: 12px;
}

.print-step {
  display: flex;
  align-items: baseline;
  gap: 16px;
  padding-block: 16px;
  border-top: 1px solid var(--mc-line);
}

.step-num {
  flex: none;
  color: var(--mc-accent);
  font-family: var(--mc-font-mono);
  font-size: 13px;
}

.step-copy {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.step-title {
  margin: 0;
  color: var(--mc-ink);
  font-size: 15px;
  font-weight: 600;
}

.step-text {
  margin: 0;
  color: var(--mc-muted);
  font-size: 14px;
  line-height: 1.5;
}

.printable-guide-link {
  display: inline-flex;
  min-height: 44px;
  align-items: center;
  gap: 6px;
  color: var(--mc-ink);
  font-size: 15px;
  font-weight: 600;
  transition: color 150ms ease;
}

.printable-guide-link:hover {
  color: var(--mc-accent);
}

/* A4 Imposition Sheet Diagram */

.sheet-card {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 28px;
  border: 1px solid var(--mc-line);
  background: var(--mc-bg);
  box-shadow: 0 18px 40px rgb(21 23 22 / 8%);
}

.sheet-label {
  color: var(--mc-muted);
  font-family: var(--mc-font-mono);
  font-size: 12px;
  letter-spacing: 0.03em;
}

.sheet-note {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  color: var(--mc-muted);
  font-family: var(--mc-font-mono);
  font-size: 12px;
  line-height: 1.4;
}

.sheet-note-icon {
  flex: none;
  width: 14px;
  height: 14px;
  color: var(--mc-accent);
}

/* Responsive */

@media (max-width: 1120px) {
  .band-inner {
    padding-inline: 28px;
  }

  .featured-mat {
    grid-template-columns: minmax(0, 1fr);
    gap: 32px;
    padding: 32px;
  }

  .templates-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .printable-grid {
    grid-template-columns: minmax(0, 1fr);
    gap: 40px;
  }
}

@media (max-width: 760px) {
  .band-inner {
    padding-inline: 18px;
  }

  .page-head {
    padding-top: 40px;
  }

  .head-row {
    flex-direction: column;
    align-items: flex-start;
    gap: 14px;
  }

  .filter-bar {
    row-gap: 8px;
  }

  .filter-tabs {
    gap: 0 12px;
  }

  .filter-tab {
    display: inline-flex;
    min-height: 44px;
    align-items: center;
    font-size: 14px;
  }

  .filter-meta {
    order: -1;
    padding-bottom: 0;
  }

  .blank-jump {
    min-height: 44px;
    padding-left: 0;
    border-left: 0;
  }

  .spread-tab {
    display: inline-flex;
    min-height: 44px;
    align-items: center;
    justify-content: center;
    padding: 10px 8px;
    font-size: 13px;
  }

  .card-cta {
    min-height: 44px;
    padding-inline: 4px;
  }

  .featured-mat {
    padding: 24px 18px;
  }

  .featured-pages {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .gallery-band {
    padding-block: 20px 64px;
  }

  .templates-grid {
    grid-template-columns: minmax(0, 1fr);
    gap: 28px;
  }

  .printable-band {
    padding-block: 64px;
  }

  .sheet-card {
    padding: 20px;
  }
}
</style>
