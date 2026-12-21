<script setup lang="ts">
import { useI18n } from '~/composables/use_i18n'
import FanzinesLayout from '~/layouts/fanzines.vue'
import SeoHead from '~/components/seo_head.vue'
import SiteHeader from '~/components/site_header.vue'
import SiteFooter from '~/components/site_footer.vue'
import LocalizedLink from '~/components/localized_link.vue'
import SheetImpositionDiagram from '~/components/sheet_imposition_diagram.vue'
import FoldGuide from '~/components/zine/fold_guide.vue'
import Icon from '~/components/ui/icon.vue'
import { toLines } from '~/utils/text_lines'

defineOptions({ layout: FanzinesLayout })

const SUMMARY_KEYS = ['format', 'materials', 'binding', 'time'] as const
const TOC_SECTIONS = ['what', 'imposition', 'design', 'steps', 'paper', 'faq'] as const
const FOLD_STEPS = ['print', 'foldLengthwise', 'foldQuarters', 'cutCenter', 'foldBooklet'] as const
const PAPER_TIPS = ['weight', 'scale', 'bw', 'margins'] as const
const FAQ_KEYS = ['paperSize', 'scale', 'blackAndWhite', 'photocopy', 'noAccount'] as const

const { t } = useI18n()
</script>

<template>
  <SeoHead
    route="guide"
    og-type="article"
    :title="t('guide.seo.title')"
    :social-title="`${t('guide.seo.title')} | Fanzines`"
    :description="t('guide.seo.description')"
    :social-description="t('guide.seo.socialDescription')"
    :image-alt="t('guide.seo.imageAlt')"
  />

  <div class="guide-page">
    <a class="skip-link" :href="`#${t('guide.anchors.content')}`">{{ t('home.skip') }}</a>

    <SiteHeader active="guide" />

    <main :id="t('guide.anchors.content')">
      <section class="guide-hero" aria-labelledby="guide-title">
        <div class="band-inner guide-hero-grid">
          <div class="guide-hero-copy">
            <p class="guide-tag">{{ t('guide.hero.eyebrow') }}</p>
            <h1 id="guide-title" class="guide-title">
              <span v-for="line in toLines(t('guide.hero.title'))" :key="line">{{ line }}</span>
            </h1>
            <p class="guide-lede">{{ t('guide.hero.lede') }}</p>

            <div class="guide-hero-actions">
              <LocalizedLink to="editor" class="btn btn-accent">
                {{ t('guide.hero.primaryCta') }}
                <Icon class="btn-icon" name="i-lucide-arrow-right" aria-hidden="true" />
              </LocalizedLink>
              <LocalizedLink to="templates" class="btn btn-on-mat">
                {{ t('guide.hero.secondaryCta') }}
              </LocalizedLink>
            </div>
          </div>

          <aside class="summary-card" :aria-label="t('guide.summary.title')">
            <p class="summary-eyebrow">{{ t('guide.summary.title') }}</p>
            <ul class="summary-list">
              <li v-for="(itemKey, index) in SUMMARY_KEYS" :key="itemKey" class="summary-item">
                <span class="summary-num" aria-hidden="true">{{
                  String(index + 1).padStart(2, '0')
                }}</span>
                <span>{{ t(`guide.summary.items.${itemKey}`) }}</span>
              </li>
            </ul>
          </aside>
        </div>
      </section>

      <section class="guide-body">
        <div class="band-inner guide-body-grid">
          <aside class="guide-aside">
            <nav class="toc" :aria-label="t('guide.toc.title')">
              <p class="toc-title">{{ t('guide.toc.title') }}</p>
              <ol class="toc-list">
                <li v-for="(sectionKey, index) in TOC_SECTIONS" :key="sectionKey">
                  <a class="toc-link" :href="`#${t(`guide.anchors.${sectionKey}`)}`">
                    <span class="toc-num" aria-hidden="true">{{
                      String(index + 1).padStart(2, '0')
                    }}</span>
                    <span>{{ t(`guide.sections.${sectionKey}.title`) }}</span>
                  </a>
                </li>
              </ol>
            </nav>

            <div class="aside-card">
              <p class="aside-card-title">{{ t('guide.toc.ctaTitle') }}</p>
              <p class="aside-card-body">{{ t('guide.toc.ctaBody') }}</p>
              <LocalizedLink to="editor" class="aside-card-link">
                {{ t('guide.toc.ctaLink') }}
                <Icon class="btn-icon" name="i-lucide-arrow-right" aria-hidden="true" />
              </LocalizedLink>
            </div>
          </aside>

          <article class="guide-article">
            <section :id="t('guide.anchors.what')" class="guide-section">
              <div class="section-head">
                <span class="section-num" aria-hidden="true">01</span>
                <h2 class="section-title">{{ t('guide.sections.what.title') }}</h2>
              </div>
              <div class="section-content">
                <p class="section-text">{{ t('guide.sections.what.p1') }}</p>
                <p class="section-text">{{ t('guide.sections.what.p2') }}</p>
              </div>
            </section>

            <section :id="t('guide.anchors.imposition')" class="guide-section">
              <div class="section-head">
                <span class="section-num" aria-hidden="true">02</span>
                <h2 class="section-title">{{ t('guide.sections.imposition.title') }}</h2>
              </div>
              <div class="section-content">
                <p class="section-text">{{ t('guide.sections.imposition.p1') }}</p>
                <p class="section-text">{{ t('guide.sections.imposition.p2') }}</p>

                <figure class="diagram-card">
                  <figcaption class="diagram-label">
                    {{ t('guide.sections.imposition.sheetLabel') }}
                  </figcaption>
                  <SheetImpositionDiagram :aria-label="t('guide.sections.imposition.sheetAlt')" />
                  <p class="diagram-note">
                    <Icon class="diagram-note-icon" name="i-lucide-scissors" aria-hidden="true" />
                    {{ t('guide.sections.imposition.sheetNote') }}
                  </p>
                </figure>
              </div>
            </section>

            <section :id="t('guide.anchors.design')" class="guide-section">
              <div class="section-head">
                <span class="section-num" aria-hidden="true">03</span>
                <h2 class="section-title">{{ t('guide.sections.design.title') }}</h2>
              </div>
              <div class="section-content">
                <p class="section-text">{{ t('guide.sections.design.p1') }}</p>

                <div class="workflow-grid">
                  <div class="workflow-card">
                    <h3 class="workflow-title">{{ t('guide.sections.design.digitalTitle') }}</h3>
                    <p class="workflow-text">{{ t('guide.sections.design.digitalText') }}</p>
                    <LocalizedLink to="editor" class="workflow-link">
                      {{ t('guide.sections.design.editorLink') }}
                      <Icon class="btn-icon" name="i-lucide-arrow-right" aria-hidden="true" />
                    </LocalizedLink>
                  </div>

                  <div class="workflow-card">
                    <h3 class="workflow-title">{{ t('guide.sections.design.analogTitle') }}</h3>
                    <p class="workflow-text">{{ t('guide.sections.design.analogText') }}</p>
                    <LocalizedLink to="templates" class="workflow-link">
                      {{ t('guide.sections.design.templatesLink') }}
                      <Icon class="btn-icon" name="i-lucide-arrow-right" aria-hidden="true" />
                    </LocalizedLink>
                  </div>
                </div>
              </div>
            </section>

            <section :id="t('guide.anchors.steps')" class="guide-section">
              <div class="section-head">
                <span class="section-num" aria-hidden="true">04</span>
                <h2 class="section-title">{{ t('guide.sections.steps.title') }}</h2>
              </div>
              <div class="section-content">
                <p class="section-text">{{ t('guide.sections.steps.intro') }}</p>

                <figure class="diagram-card">
                  <FoldGuide />
                  <figcaption class="diagram-label">
                    {{ t('guide.sections.steps.diagramCaption') }}
                  </figcaption>
                </figure>

                <ol class="steps-list">
                  <li v-for="(stepKey, index) in FOLD_STEPS" :key="stepKey" class="step-item">
                    <span class="step-num" aria-hidden="true">{{
                      String(index + 1).padStart(2, '0')
                    }}</span>
                    <div class="step-copy">
                      <h3 class="step-title">
                        {{ t(`guide.sections.steps.items.${stepKey}.title`) }}
                      </h3>
                      <p class="step-text">
                        {{ t(`guide.sections.steps.items.${stepKey}.text`) }}
                      </p>
                    </div>
                  </li>
                </ol>
              </div>
            </section>

            <section :id="t('guide.anchors.paper')" class="guide-section">
              <div class="section-head">
                <span class="section-num" aria-hidden="true">05</span>
                <h2 class="section-title">{{ t('guide.sections.paper.title') }}</h2>
              </div>
              <div class="section-content">
                <p class="section-text">{{ t('guide.sections.paper.intro') }}</p>

                <div class="tips-grid">
                  <div v-for="tipKey in PAPER_TIPS" :key="tipKey" class="tip-card">
                    <h3 class="tip-title">{{ t(`guide.sections.paper.items.${tipKey}.title`) }}</h3>
                    <p class="tip-text">{{ t(`guide.sections.paper.items.${tipKey}.text`) }}</p>
                  </div>
                </div>
              </div>
            </section>

            <section :id="t('guide.anchors.faq')" class="guide-section">
              <div class="section-head">
                <span class="section-num" aria-hidden="true">06</span>
                <h2 class="section-title">{{ t('guide.sections.faq.title') }}</h2>
              </div>
              <div class="section-content">
                <dl class="faq-list">
                  <div v-for="faqKey in FAQ_KEYS" :key="faqKey" class="faq-item">
                    <dt class="faq-question">
                      {{ t(`guide.sections.faq.items.${faqKey}.question`) }}
                    </dt>
                    <dd class="faq-answer">
                      {{ t(`guide.sections.faq.items.${faqKey}.answer`) }}
                    </dd>
                  </div>
                </dl>
              </div>
            </section>
          </article>
        </div>
      </section>

      <section class="guide-closing" aria-labelledby="guide-closing-title">
        <div class="band-inner guide-closing-inner">
          <div class="guide-closing-copy">
            <h2 id="guide-closing-title" class="closing-title">{{ t('guide.closing.title') }}</h2>
            <p class="closing-lede">{{ t('guide.closing.lede') }}</p>
          </div>
          <div class="guide-closing-actions">
            <LocalizedLink to="editor" class="btn btn-accent">
              {{ t('guide.closing.primaryCta') }}
              <Icon class="btn-icon" name="i-lucide-arrow-right" aria-hidden="true" />
            </LocalizedLink>
            <LocalizedLink to="templates" class="btn btn-outline-ink">
              {{ t('guide.closing.secondaryCta') }}
            </LocalizedLink>
          </div>
        </div>
      </section>
    </main>

    <SiteFooter />
  </div>
</template>

<style scoped>
.guide-page {
  display: flex;
  min-height: 100dvh;
  flex-direction: column;
  overflow-x: clip;
  background: var(--mc-bg);
  color: var(--mc-ink);
  font-family: var(--mc-font-ui);
}

.guide-page a:focus-visible,
.guide-page button:focus-visible {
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
  min-height: 44px;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 12px 20px;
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
    color 160ms ease;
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
  background: rgb(255 255 255 / 8%);
}

.btn-outline-ink {
  border-color: var(--mc-ink);
  background: transparent;
  color: var(--mc-ink);
}

.btn-outline-ink:hover {
  background: var(--mc-ink);
  color: #ffffff;
}

.btn-icon {
  flex: none;
  width: 16px;
  height: 16px;
}

/* Hero on Cutting Mat */

.guide-hero {
  padding-block: 56px 72px;
  background-color: var(--mc-mat);
  background-image:
    linear-gradient(to right, rgb(255 255 255 / 4.5%) 1px, transparent 1px),
    linear-gradient(to bottom, rgb(255 255 255 / 4.5%) 1px, transparent 1px);
  background-size: 48px 48px;
  color: var(--mc-mat-text);
}

.guide-hero-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr);
  align-items: end;
  gap: 56px;
}

.guide-hero-copy {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 20px;
  min-width: 0;
}

.guide-tag {
  margin: 0;
  color: var(--mc-mat-muted);
  font-family: var(--mc-font-mono);
  font-size: 12px;
  letter-spacing: 0.05em;
  text-transform: uppercase;
}

.guide-title {
  margin: 0;
  color: var(--mc-mat-text);
  font-family: var(--mc-font-display);
  font-size: clamp(2.25rem, 4.4vw, 3.6rem);
  font-weight: 700;
  letter-spacing: -0.03em;
  line-height: 1.03;
}

.guide-title span {
  display: block;
}

.guide-lede {
  max-width: 580px;
  margin: 0;
  color: var(--mc-mat-text);
  font-size: 17px;
  line-height: 1.55;
  opacity: 0.92;
}

.guide-hero-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  padding-top: 6px;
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

.guide-body {
  padding-block: 72px 96px;
  background: var(--mc-bg);
}

.guide-body-grid {
  display: grid;
  grid-template-columns: 280px minmax(0, 1fr);
  align-items: start;
  gap: 72px;
}

.guide-aside {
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
  gap: 6px;
}

.toc-link {
  display: flex;
  align-items: baseline;
  gap: 10px;
  padding-block: 4px;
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

.aside-card {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 10px;
  padding: 20px;
  border: 1px solid var(--mc-line);
  border-radius: 6px;
  background: var(--mc-surface);
}

.aside-card-title {
  margin: 0;
  color: var(--mc-ink);
  font-size: 15px;
  font-weight: 600;
  line-height: 1.3;
}

.aside-card-body {
  margin: 0;
  color: var(--mc-muted);
  font-size: 14px;
  line-height: 1.5;
}

.aside-card-link {
  display: inline-flex;
  min-height: 44px;
  align-items: center;
  gap: 6px;
  color: var(--mc-ink);
  font-size: 14px;
  font-weight: 600;
  transition: color 150ms ease;
}

.aside-card-link:hover {
  color: var(--mc-accent);
}

/* Article */

.guide-article {
  min-width: 0;
  max-width: 780px;
}

.guide-section {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding-block: 40px;
  scroll-margin-top: 32px;
}

.guide-section:first-child {
  padding-top: 0;
}

.guide-section + .guide-section {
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
  font-size: clamp(1.45rem, 2.3vw, 1.85rem);
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.18;
}

.section-content {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding-left: 34px;
}

.section-text {
  margin: 0;
  color: var(--mc-ink);
  font-size: 16px;
  line-height: 1.65;
}

/* Diagrams */

.diagram-card {
  display: flex;
  flex-direction: column;
  gap: 14px;
  margin-block: 8px;
  padding: 24px;
  border: 1px solid var(--mc-line);
  background: var(--mc-surface);
}

.diagram-label {
  color: var(--mc-muted);
  font-family: var(--mc-font-mono);
  font-size: 12px;
  letter-spacing: 0.03em;
}

.diagram-note {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  color: var(--mc-muted);
  font-family: var(--mc-font-mono);
  font-size: 12px;
  line-height: 1.4;
}

.diagram-note-icon {
  flex: none;
  width: 14px;
  height: 14px;
  color: var(--mc-accent);
}

/* Workflow cards */

.workflow-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
  margin-top: 4px;
}

.workflow-card {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 10px;
  padding: 20px;
  border: 1px solid var(--mc-line);
  border-radius: 6px;
  background: var(--mc-surface);
}

.workflow-title {
  margin: 0;
  color: var(--mc-ink);
  font-size: 16px;
  font-weight: 600;
  line-height: 1.3;
}

.workflow-text {
  margin: 0;
  color: var(--mc-muted);
  font-size: 14px;
  line-height: 1.55;
}

.workflow-link {
  display: inline-flex;
  min-height: 44px;
  align-items: center;
  gap: 6px;
  margin-top: auto;
  color: var(--mc-ink);
  font-size: 14px;
  font-weight: 600;
  transition: color 150ms ease;
}

.workflow-link:hover {
  color: var(--mc-accent);
}

/* Fold steps */

.steps-list {
  display: flex;
  flex-direction: column;
  margin-top: 4px;
}

.step-item {
  display: flex;
  align-items: baseline;
  gap: 16px;
  padding-block: 18px;
  border-top: 1px solid var(--mc-line);
}

.step-num {
  flex: none;
  color: var(--mc-accent);
  font-family: var(--mc-font-mono);
  font-size: 13px;
  font-weight: 600;
}

.step-copy {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.step-title {
  margin: 0;
  color: var(--mc-ink);
  font-size: 16px;
  font-weight: 600;
  line-height: 1.35;
}

.step-text {
  margin: 0;
  color: var(--mc-muted);
  font-size: 15px;
  line-height: 1.6;
}

/* Paper tips */

.tips-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.tip-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 20px;
  border: 1px solid var(--mc-line);
  border-radius: 6px;
  background: var(--mc-bg);
}

.tip-title {
  margin: 0;
  color: var(--mc-ink);
  font-size: 15px;
  font-weight: 600;
  line-height: 1.35;
}

.tip-text {
  margin: 0;
  color: var(--mc-muted);
  font-size: 14px;
  line-height: 1.55;
}

/* FAQ */

.faq-list {
  display: flex;
  flex-direction: column;
}

.faq-item {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-block: 20px;
  border-top: 1px solid var(--mc-line);
}

.faq-item:first-child {
  padding-top: 0;
  border-top: 0;
}

.faq-question {
  color: var(--mc-ink);
  font-size: 16px;
  font-weight: 600;
  line-height: 1.35;
}

.faq-answer {
  color: var(--mc-muted);
  font-size: 15px;
  line-height: 1.6;
}

/* Closing Band */

.guide-closing {
  padding-block: 72px;
  border-top: 1px solid var(--mc-line);
  background: var(--mc-surface);
}

.guide-closing-inner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 24px 40px;
}

.guide-closing-copy {
  display: flex;
  flex-direction: column;
  gap: 10px;
  max-width: 560px;
}

.closing-title {
  margin: 0;
  color: var(--mc-ink);
  font-family: var(--mc-font-display);
  font-size: clamp(1.75rem, 3vw, 2.4rem);
  font-weight: 700;
  letter-spacing: -0.025em;
  line-height: 1.08;
}

.closing-lede {
  margin: 0;
  color: var(--mc-muted);
  font-size: 16px;
  line-height: 1.55;
}

.guide-closing-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}

/* Responsive */

@media (max-width: 1040px) {
  .band-inner {
    padding-inline: 28px;
  }

  .guide-hero-grid {
    grid-template-columns: minmax(0, 1fr);
    gap: 36px;
  }

  .guide-body-grid {
    grid-template-columns: minmax(0, 1fr);
    gap: 44px;
  }

  .guide-aside {
    position: static;
  }
}

@media (max-width: 760px) {
  .band-inner {
    padding-inline: 18px;
  }

  .guide-hero {
    padding-block: 36px 48px;
  }

  .summary-card {
    padding: 20px;
  }

  .guide-body {
    padding-block: 48px 64px;
  }

  .toc-link {
    min-height: 44px;
    align-items: center;
    padding-block: 6px;
  }

  .section-content {
    padding-left: 0;
  }

  .diagram-card {
    padding: 16px;
  }

  .workflow-grid,
  .tips-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .guide-closing {
    padding-block: 56px;
  }
}
</style>
