<script setup lang="ts">
import { computed, ref } from 'vue'
import type { CSSProperties } from 'vue'
import { useI18n } from '~/composables/use_i18n'
import type { PageId } from '~/types/zine'
import {
  getSocialCarouselSlides,
  getSocialSpineWidth,
  SOCIAL_BOOK_APPEARANCES,
  SOCIAL_CAROUSEL_BACKDROPS,
  SOCIAL_COVER_EDGE_WIDTH,
  type SocialSlideSpec,
} from '~/utils/export_social'
import { useReviewStageNavigation } from '~/composables/use_review_stage_navigation'
import { useTrackedZinePageSelection } from '~/composables/use_tracked_zine_page_selection'
import { useZineEditorView } from '~/composables/use_zine_editor_view'
import { useZinePageLabels } from '~/composables/use_zine_page_labels'
import ZinePageRender from '~/components/zine/zine_page_render.vue'
import Icon from '~/components/ui/icon.vue'

type SlideDirection = 'forward' | 'backward'

type SlideItem = {
  index: number
  spec: SocialSlideSpec
  isDouble: boolean
  shortLabel: string
  fullLabel: string
}

const props = defineProps<{
  compact?: boolean
}>()

const emit = defineEmits<{
  select: [pageId: PageId]
}>()

const ARROW_GUTTER_DESKTOP = 148
const ARROW_GUTTER_COMPACT = 100 // Two 44px arrows and two 6px gaps
const FILENAME_RESERVE_DESKTOP = 36
const MAX_FRAME_HEIGHT_COMPACT = 420

const { t } = useI18n()
const { selectTrackedPage } = useTrackedZinePageSelection()
const { pageName, spreadLabels } = useZinePageLabels()
const { socialAspect, socialBackdrop, socialSlideIndex } = useZineEditorView()

const stageRef = ref<HTMLElement | null>(null)
const slideDirection = ref<SlideDirection>('forward')

const slides = computed<SlideItem[]>(() =>
  getSocialCarouselSlides(socialAspect.value).map((spec, index) => ({
    index,
    spec,
    isDouble: spec.pageIds.length === 2,
    ...spreadLabels(spec.pageIds),
  }))
)

const currentSlide = computed(() => slides.value[socialSlideIndex.value] ?? slides.value[0])
const canGoPrevious = computed(() => socialSlideIndex.value > 0)
const canGoNext = computed(() => socialSlideIndex.value < slides.value.length - 1)
const transitionName = computed(() =>
  slideDirection.value === 'forward' ? 'slide-forward' : 'slide-backward'
)

const { stageSize, handleStagePointerDown, isSwipeClickSuppressed } = useReviewStageNavigation(
  stageRef,
  {
    onPrevious: goPrevious,
    onNext: goNext,
    ignoreSwipeSelector: '.social-arrow, .slide-filename',
  }
)

const slideScale = computed(() => {
  const { width: slideWidth, height: slideHeight } = currentSlide.value.spec
  const { width, height } = stageSize

  if (props.compact) {
    const availableWidth = Math.max(160, width - ARROW_GUTTER_COMPACT)
    return Math.min(availableWidth / slideWidth, MAX_FRAME_HEIGHT_COMPACT / slideHeight)
  }

  if (!width || !height) {
    return Math.min(460 / slideWidth, 520 / slideHeight)
  }

  const availableWidth = Math.max(180, width - ARROW_GUTTER_DESKTOP)
  const availableHeight = Math.max(180, height - FILENAME_RESERVE_DESKTOP)
  return Math.min(availableWidth / slideWidth, availableHeight / slideHeight)
})

const frameWidth = computed(() => Math.round(currentSlide.value.spec.width * slideScale.value))
const frameHeight = computed(() => Math.round(currentSlide.value.spec.height * slideScale.value))
const renderedPageWidth = computed(() =>
  Math.max(1, Math.round(currentSlide.value.spec.pageWidth * slideScale.value))
)

const frameStyle = computed<CSSProperties>(() => ({
  width: `${frameWidth.value}px`,
  height: `${frameHeight.value}px`,
  backgroundColor: SOCIAL_CAROUSEL_BACKDROPS[socialBackdrop.value],
}))

const bookStyle = computed<CSSProperties>(() => {
  const { spec } = currentSlide.value
  const scale = slideScale.value
  const totalWidth = spec.pageWidth * spec.pageIds.length
  const appearance = SOCIAL_BOOK_APPEARANCES[socialBackdrop.value]
  const shadowBlur = Math.max(8, Math.round(appearance.shadowBlur * scale))
  const shadowOffsetY = Math.max(4, Math.round(appearance.shadowOffsetY * scale))
  const edgeWidth = Math.max(4, Math.round(SOCIAL_COVER_EDGE_WIDTH * scale))

  return {
    'left': `${(spec.x / spec.width) * 100}%`,
    'top': `${(spec.y / spec.height) * 100}%`,
    'width': `${(totalWidth / spec.width) * 100}%`,
    'height': `${(spec.pageHeight / spec.height) * 100}%`,
    'boxShadow': `0 ${shadowOffsetY}px ${shadowBlur}px ${appearance.shadowColor}`,
    '--book-border': appearance.borderColor,
    '--edge-width': `${edgeWidth}px`,
  }
})

const spineGutterStyle = computed<CSSProperties>(() => {
  const nativeSpineWidth = getSocialSpineWidth(currentSlide.value.spec.pageWidth)
  const scaledWidth = Math.max(10, Math.round(nativeSpineWidth * slideScale.value))
  return {
    width: `${scaledWidth}px`,
  }
})

function goToSlide(index: number) {
  if (index < 0 || index >= slides.value.length) return
  if (index === socialSlideIndex.value) return

  slideDirection.value = index > socialSlideIndex.value ? 'forward' : 'backward'
  socialSlideIndex.value = index
}

function goPrevious() {
  goToSlide(socialSlideIndex.value - 1)
}

function goNext() {
  goToSlide(socialSlideIndex.value + 1)
}

function choosePage(pageId: PageId) {
  if (isSwipeClickSuppressed()) return

  selectTrackedPage(pageId, { input_method: 'review_social' })
  emit('select', pageId)
}
</script>

<template>
  <div
    class="social"
    :class="{ 'is-compact': compact }"
    role="region"
    :aria-label="t('editor.review.social.previewLabel')"
    data-testid="social-preview"
  >
    <div ref="stageRef" class="social-stage" @pointerdown="handleStagePointerDown">
      <div class="social-slide-row">
        <button
          type="button"
          class="social-arrow"
          :aria-label="t('editor.review.social.previousSlide')"
          :disabled="!canGoPrevious"
          @click="goPrevious"
        >
          <Icon name="i-lucide-chevron-left" aria-hidden="true" />
        </button>

        <div class="social-frame-slot">
          <Transition :name="transitionName" mode="out-in">
            <div
              :key="currentSlide.index"
              class="slide-frame"
              :class="`is-backdrop-${socialBackdrop}`"
              :style="frameStyle"
              :data-aspect="socialAspect"
              :data-backdrop="socialBackdrop"
              :data-slide="currentSlide.index + 1"
              data-testid="social-slide-frame"
            >
              <div
                class="slide-book"
                :class="{
                  'is-double': currentSlide.isDouble,
                  'is-front': currentSlide.index === 0,
                  'is-back': currentSlide.index === slides.length - 1,
                }"
                :style="bookStyle"
              >
                <button
                  v-for="pageId in currentSlide.spec.pageIds"
                  :key="pageId"
                  type="button"
                  class="slide-page"
                  :aria-label="t('editor.canvas.editPage', { page: pageName(pageId) })"
                  :title="t('editor.canvas.editPage', { page: pageName(pageId) })"
                  :data-testid="`social-page-${pageId}`"
                  @click="choosePage(pageId)"
                >
                  <ZinePageRender :page-id="pageId" :width="renderedPageWidth" />
                  <span class="page-edit-badge" aria-hidden="true">
                    {{ t('editor.review.reader.editBadge') }}
                  </span>
                </button>

                <span
                  v-if="currentSlide.isDouble"
                  class="spine-gutter"
                  :style="spineGutterStyle"
                  aria-hidden="true"
                />
              </div>
            </div>
          </Transition>
        </div>

        <button
          type="button"
          class="social-arrow"
          :aria-label="t('editor.review.social.nextSlide')"
          :disabled="!canGoNext"
          @click="goNext"
        >
          <Icon name="i-lucide-chevron-right" aria-hidden="true" />
        </button>
      </div>

      <p class="slide-filename" data-testid="social-slide-filename">
        {{ currentSlide.spec.filename }}
      </p>
    </div>

    <div class="social-footer">
      <div
        class="ed-segment social-steps"
        role="group"
        :aria-label="t('editor.review.social.slidesLabel')"
      >
        <button
          v-for="slide in slides"
          :key="slide.index"
          type="button"
          class="ed-segment-item"
          :class="{ 'is-active': slide.index === socialSlideIndex }"
          :aria-pressed="slide.index === socialSlideIndex"
          :aria-label="slide.fullLabel"
          @click="goToSlide(slide.index)"
        >
          {{ compact ? slide.shortLabel : `${slide.index + 1} · ${slide.shortLabel}` }}
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.social {
  display: flex;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  flex-direction: column;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
}

.social.is-compact {
  height: auto;
  gap: 14px;
}

.social-stage {
  display: flex;
  width: 100%;
  min-width: 0;
  min-height: 0;
  flex: 1;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  touch-action: pan-y;
}

.social.is-compact .social-stage {
  flex: none;
  padding-top: 2px;
}

.social-slide-row {
  display: flex;
  max-width: 100%;
  align-items: center;
  justify-content: center;
  gap: 28px;
}

.social.is-compact .social-slide-row {
  gap: 6px;
}

.social-arrow {
  display: grid;
  flex: none;
  width: 38px;
  height: 38px;
  place-items: center;
  border: 1px solid var(--mc-mat-line);
  border-radius: 999px;
  background: rgb(19 43 37 / 42%);
  color: var(--mc-mat-text);
  transition:
    border-color 160ms ease,
    background 160ms ease,
    opacity 160ms ease;
}

.social-arrow:hover:not(:disabled) {
  border-color: var(--mc-mat-text);
  background: rgb(234 241 237 / 12%);
}

.social-arrow:disabled {
  opacity: 0.35;
}

.social-arrow .iconify {
  width: 17px;
  height: 17px;
}

.social.is-compact .social-arrow {
  width: 44px;
  height: 44px;
}

.social-frame-slot {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: center;
}

.slide-frame {
  position: relative;
  flex: none;
  overflow: hidden;
  border: 1px solid rgb(7 18 15 / 14%);
  border-radius: 10px;
  box-shadow:
    0 24px 56px rgb(7 18 15 / 44%),
    0 2px 8px rgb(7 18 15 / 24%);
  transition:
    width 180ms ease,
    height 180ms ease,
    background-color 160ms ease;
}

.slide-frame.is-backdrop-studio {
  border-color: rgb(255 255 255 / 8%);
}

.social.is-compact .slide-frame {
  border-radius: 8px;
  transition-property: background-color;
  box-shadow:
    0 14px 32px rgb(7 18 15 / 38%),
    0 2px 6px rgb(7 18 15 / 20%);
}

.slide-book {
  position: absolute;
  display: flex;
  background: #ffffff;
}

.slide-book::after {
  position: absolute;
  inset: 0;
  z-index: 3;
  box-shadow: inset 0 0 0 1px var(--book-border, rgb(11 10 9 / 8%));
  content: '';
  pointer-events: none;
}

.slide-page {
  position: relative;
  display: block;
  flex: 1 1 0;
  width: 0;
  height: 100%;
  min-width: 0;
  padding: 0;
  overflow: hidden;
  border: 0;
  background: #ffffff;
  text-align: left;
}

.slide-book.is-front .slide-page::before {
  position: absolute;
  inset: 0 auto 0 0;
  z-index: 1;
  width: var(--edge-width, 6px);
  background: linear-gradient(to right, rgb(11 10 9 / 18%), transparent);
  content: '';
  pointer-events: none;
}

.slide-book.is-back .slide-page::before {
  position: absolute;
  inset: 0 0 0 auto;
  z-index: 1;
  width: var(--edge-width, 6px);
  background: linear-gradient(to left, rgb(11 10 9 / 18%), transparent);
  content: '';
  pointer-events: none;
}

.slide-page::after {
  position: absolute;
  inset: 0;
  z-index: 4;
  box-shadow: inset 0 0 0 0 transparent;
  content: '';
  pointer-events: none;
  transition: box-shadow 160ms ease;
}

.slide-page:hover::after {
  box-shadow: inset 0 0 0 2px var(--mc-accent);
}

.slide-page:focus-visible {
  outline: 0;
}

.slide-page:focus-visible::after {
  box-shadow:
    inset 0 0 0 2px var(--mc-accent),
    inset 0 0 0 3px var(--mc-ink);
}

.page-edit-badge {
  position: absolute;
  right: 6px;
  bottom: 6px;
  z-index: 5;
  padding: 3px 7px;
  border-radius: 4px;
  background: var(--mc-accent);
  color: var(--mc-ink);
  font-family: var(--mc-font-mono);
  font-size: 10.5px;
  font-weight: 600;
  line-height: 13px;
  opacity: 0;
  pointer-events: none;
  transform: translateY(3px);
  transition:
    opacity 160ms ease,
    transform 160ms ease;
}

.slide-page:hover .page-edit-badge,
.slide-page:focus-visible .page-edit-badge {
  opacity: 1;
  transform: translateY(0);
}

.spine-gutter {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 50%;
  z-index: 2;
  background: linear-gradient(
    to right,
    transparent 0%,
    rgb(11 10 9 / 8%) 34%,
    rgb(11 10 9 / 22%) 49%,
    rgb(11 10 9 / 30%) 50%,
    rgb(11 10 9 / 12%) 54%,
    rgb(11 10 9 / 5%) 68%,
    transparent 100%
  );
  pointer-events: none;
  transform: translateX(-50%);
}

.slide-filename {
  margin: 0;
  color: var(--mc-mat-muted);
  font-family: var(--mc-font-mono);
  font-size: 11.5px;
  line-height: 16px;
  letter-spacing: 0.01em;
}

/* Slide transitions */

.slide-forward-leave-active,
.slide-backward-leave-active {
  transition:
    transform 120ms ease-in,
    opacity 120ms ease-in;
}

.slide-forward-enter-active,
.slide-backward-enter-active {
  transition:
    transform 170ms cubic-bezier(0.22, 1, 0.36, 1),
    opacity 170ms ease-out;
}

.slide-forward-leave-to {
  opacity: 0;
  transform: translateX(-14px);
}

.slide-forward-enter-from {
  opacity: 0;
  transform: translateX(16px);
}

.slide-backward-leave-to {
  opacity: 0;
  transform: translateX(14px);
}

.slide-backward-enter-from {
  opacity: 0;
  transform: translateX(-16px);
}

/* Footer slide switcher */

.social-footer {
  display: flex;
  width: 100%;
  flex: none;
  align-items: center;
  justify-content: center;
}

.social-steps {
  max-width: 100%;
}

.social-steps .ed-segment-item {
  display: block;
  flex: 0 1 auto;
  min-width: 0;
  padding: 6px min(12px, 2cqi);
  overflow: hidden;
  font-family: var(--mc-font-mono);
  font-size: 11.5px;
  line-height: 16px;
  text-align: center;
  text-overflow: ellipsis;
}

.social.is-compact .social-steps {
  width: 100%;
  max-width: 460px;
}

.social.is-compact .social-steps .ed-segment-item {
  flex: 1 1 auto;
  min-width: 44px;
  min-height: 44px;
  padding: 6px 4px;
  font-size: 12px;
}

@media (prefers-reduced-motion: reduce) {
  .slide-forward-leave-active,
  .slide-forward-enter-active,
  .slide-backward-leave-active,
  .slide-backward-enter-active,
  .slide-frame,
  .slide-page::after,
  .page-edit-badge,
  .social-arrow {
    transition-duration: 0ms !important;
  }

  .slide-forward-leave-to,
  .slide-forward-enter-from,
  .slide-backward-leave-to,
  .slide-backward-enter-from {
    transform: none !important;
  }
}
</style>
