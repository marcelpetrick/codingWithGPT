<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { CSSProperties } from 'vue'
import type { LoadedFont } from '~/types/fanzine_file'
import { useI18n } from '~/composables/use_i18n'
import { PAGE_IDS, type PageId, type PageStyle, type ZineElement } from '~/types/zine'
import { PAGE_H, PAGE_W, READING_SPREADS, type DigitalPdfLayout } from '~/utils/zine_layout'
import { useReaderZoom } from '~/composables/use_reader_zoom'
import { useReviewStageNavigation } from '~/composables/use_review_stage_navigation'
import { useTrackedZinePageSelection } from '~/composables/use_tracked_zine_page_selection'
import { useZinePageLabels } from '~/composables/use_zine_page_labels'
import ZinePageRender from '~/components/zine/zine_page_render.vue'
import Icon from '~/components/ui/icon.vue'

type TurnDirection = 'forward' | 'backward'

const props = defineProps<{
  compact?: boolean
  digitalLayout?: DigitalPdfLayout
  readonly?: boolean
  singlePage?: boolean
  controlsHidden?: boolean
  elementsByPage?: Record<PageId, ZineElement[]>
  fonts?: LoadedFont[]
  pageStyles?: Record<PageId, PageStyle>
}>()

const emit = defineEmits<{
  select: [pageId: PageId]
  completed: []
}>()

const PAGE_RATIO = PAGE_H / PAGE_W
const MIN_PAGE_WIDTH = 120
const MAX_PAGE_WIDTH_DESKTOP = 480
const MAX_PAGE_WIDTH_MOBILE = 260

const { t } = useI18n()
const selectTrackedPage = props.readonly ? null : useTrackedZinePageSelection().selectTrackedPage
const { pageName, spreadLabels } = useZinePageLabels()

const stageRef = ref<HTMLElement | null>(null)
const selectedPage = ref<PageId>('front-cover')
const turnDirection = ref<TurnDirection>('forward')

const individualPages = computed(() => props.digitalLayout === 'pages')
const spreads = computed(() => {
  const groups =
    props.singlePage || individualPages.value
      ? PAGE_IDS.map((id) => [id])
      : READING_SPREADS.map((pair) => pair.filter((id): id is PageId => id !== null))
  return groups.map((pageIds, index) => {
    return {
      index,
      pageIds,
      isDouble: pageIds.length === 2,
      ...spreadLabels(pageIds),
    }
  })
})

const spreadIndex = computed(() =>
  spreads.value.findIndex(({ pageIds }) => pageIds.includes(selectedPage.value))
)
const currentSpread = computed(() => spreads.value[spreadIndex.value] ?? spreads.value[0])
const pageCount = computed(() =>
  t('reader.pageCount', { current: spreadIndex.value + 1, total: spreads.value.length })
)
const canGoPrevious = computed(() => spreadIndex.value > 0)
const canGoNext = computed(() => spreadIndex.value < spreads.value.length - 1)
const transitionName = computed(() =>
  turnDirection.value === 'forward' ? 'flip-forward' : 'flip-backward'
)
const visiblePages = computed<PageId[]>(() => currentSpread.value.pageIds)

const { stageSize, handleStagePointerDown, isSwipeClickSuppressed } = useReviewStageNavigation(
  stageRef,
  {
    onPrevious: goPrevious,
    onNext: goNext,
  }
)

const fitWidth = computed(() => {
  const { width, height } = stageSize
  if (!width) {
    return props.compact ? 160 : 300
  }

  if (props.singlePage) {
    return Math.max(1, Math.floor(Math.min(width - 16, (height - 16) / PAGE_RATIO)))
  }

  const widthBudget = (width - (props.compact ? 18 : 28)) / (individualPages.value ? 1 : 2)
  if (props.compact || !height) {
    return Math.round(Math.max(MIN_PAGE_WIDTH, Math.min(widthBudget, MAX_PAGE_WIDTH_MOBILE)))
  }

  const heightBudget = (height - 24) / PAGE_RATIO
  const fit = Math.min(widthBudget, heightBudget)
  return Math.round(Math.max(MIN_PAGE_WIDTH, Math.min(fit, MAX_PAGE_WIDTH_DESKTOP)))
})

const {
  pageWidth,
  zoom,
  zoomed,
  canZoomIn,
  offset,
  zoomTo,
  resetZoom,
  start,
  move,
  end,
  cancel,
  handlePanKey,
} = useReaderZoom(stageRef, stageSize, fitWidth, PAGE_RATIO)
watch([selectedPage, () => props.singlePage], resetZoom)

function startGesture(event: PointerEvent) {
  if (props.singlePage) start(event)
  // A second pointer clears the pending swipe in useReviewStageNavigation.
  if (!props.singlePage || (event.isPrimary && !zoomed.value)) handleStagePointerDown(event)
}

const pageHeight = computed(() => Math.round(pageWidth.value * PAGE_RATIO))

const pageBoxStyle = computed<CSSProperties>(() => ({
  width: `${pageWidth.value}px`,
  height: `${pageHeight.value}px`,
}))

function goToSpread(index: number) {
  if (index < 0 || index >= spreads.value.length) return
  if (index === spreadIndex.value) return

  turnDirection.value = index > spreadIndex.value ? 'forward' : 'backward'
  selectedPage.value = spreads.value[index].pageIds[0]
  if (index === spreads.value.length - 1) emit('completed')
}

function goPrevious() {
  goToSpread(spreadIndex.value - 1)
}

function goNext() {
  goToSpread(spreadIndex.value + 1)
}

function choosePage(pageId: PageId) {
  if (props.readonly || isSwipeClickSuppressed()) return

  selectTrackedPage?.(pageId, { input_method: 'review_reader' })
  emit('select', pageId)
}
</script>

<template>
  <div
    class="reader"
    :class="{ 'is-compact': compact, 'is-single': singlePage }"
    role="region"
    :aria-label="
      digitalLayout ? t('editor.review.digital.previewHeading') : t('editor.review.reader.label')
    "
    data-testid="reader-preview"
  >
    <div
      ref="stageRef"
      class="reader-stage"
      :class="{ 'is-zoomed': zoomed }"
      :tabindex="zoomed ? 0 : undefined"
      :role="singlePage ? 'group' : undefined"
      :aria-label="singlePage ? pageCount : undefined"
      @pointerdown="startGesture"
      @pointermove="move"
      @pointerup="end"
      @pointercancel="cancel"
      @lostpointercapture="cancel"
      @keydown="handlePanKey"
    >
      <div
        class="reader-viewport"
        :style="zoomed ? { translate: `${offset.x}px ${offset.y}px` } : undefined"
      >
        <Transition :name="transitionName" mode="out-in">
          <div
            :key="currentSpread.index"
            class="book"
            :class="{
              'is-double': currentSpread.isDouble,
              'is-front': currentSpread.index === 0,
              'is-back': currentSpread.index === spreads.length - 1,
            }"
          >
            <template v-for="pageId in visiblePages" :key="pageId">
              <div
                v-if="readonly"
                class="reader-page is-readonly"
                :style="pageBoxStyle"
                :data-testid="`reader-page-${pageId}`"
              >
                <ZinePageRender
                  :page-id="pageId"
                  :width="pageWidth"
                  :elements="elementsByPage?.[pageId]"
                  :fonts="fonts"
                  :page-style="pageStyles?.[pageId]"
                />
              </div>
              <button
                v-else
                type="button"
                class="reader-page"
                :style="pageBoxStyle"
                :aria-label="t('editor.canvas.editPage', { page: pageName(pageId) })"
                :title="t('editor.canvas.editPage', { page: pageName(pageId) })"
                :data-testid="`reader-page-${pageId}`"
                @click="choosePage(pageId)"
              >
                <ZinePageRender
                  :page-id="pageId"
                  :width="pageWidth"
                  :elements="elementsByPage?.[pageId]"
                  :fonts="fonts"
                  :page-style="pageStyles?.[pageId]"
                />
                <span class="page-edit-badge" aria-hidden="true">
                  {{ t('editor.review.reader.editBadge') }}
                </span>
              </button>
            </template>

            <span v-if="currentSpread.isDouble" class="spine-gutter" aria-hidden="true" />
          </div>
        </Transition>
      </div>
    </div>

    <div v-if="singlePage" v-show="!controlsHidden" class="phone-controls">
      <div class="reader-controls">
        <button
          type="button"
          class="reader-arrow"
          :aria-label="t('reader.previousPage')"
          :disabled="!canGoPrevious"
          @click="goPrevious"
        >
          <Icon name="i-lucide-chevron-left" aria-hidden="true" />
        </button>
        <span class="reader-count" role="status" aria-atomic="true">
          <span aria-hidden="true">{{ spreadIndex + 1 }} / {{ spreads.length }}</span>
          <span class="sr-only">{{ pageCount }}</span>
        </span>
        <button
          type="button"
          class="reader-arrow"
          :aria-label="t('reader.nextPage')"
          :disabled="!canGoNext"
          @click="goNext"
        >
          <Icon name="i-lucide-chevron-right" aria-hidden="true" />
        </button>
      </div>
      <div class="reader-controls">
        <button
          type="button"
          class="reader-arrow"
          :aria-label="t('reader.zoomOut')"
          :disabled="!zoomed"
          @click="zoomTo(zoom - 0.5)"
        >
          <Icon name="i-lucide-minus" aria-hidden="true" />
        </button>
        <button
          type="button"
          class="reader-arrow zoom-reset"
          :title="t('reader.resetZoom')"
          :aria-label="t('reader.resetZoom')"
          :disabled="!zoomed"
          @click="resetZoom"
        >
          <span aria-live="polite">{{ Math.round(zoom * 100) }}%</span>
        </button>
        <button
          type="button"
          class="reader-arrow"
          :aria-label="t('reader.zoomIn')"
          :disabled="!canZoomIn"
          @click="zoomTo(zoom + 0.5)"
        >
          <Icon name="i-lucide-plus" aria-hidden="true" />
        </button>
      </div>
    </div>

    <div v-else class="reader-footer" :class="{ 'is-pages': individualPages }">
      <div class="reader-meta" aria-live="polite">
        <strong class="reader-spread-title">{{ currentSpread.fullLabel }}</strong>
        <span class="reader-spread-position">
          {{
            t('editor.review.reader.position', {
              current: currentSpread.index + 1,
              total: spreads.length,
            })
          }}
        </span>
      </div>

      <div class="reader-controls">
        <button
          type="button"
          class="reader-arrow"
          :aria-label="
            individualPages ? t('reader.previousPage') : t('editor.review.reader.previousSpread')
          "
          :disabled="!canGoPrevious"
          @click="goPrevious"
        >
          <Icon name="i-lucide-chevron-left" aria-hidden="true" />
        </button>

        <div
          class="ed-segment reader-steps"
          role="group"
          :aria-label="
            individualPages
              ? t('editor.review.digital.pages')
              : t('editor.review.reader.spreadsLabel')
          "
        >
          <button
            v-for="spread in spreads"
            :key="spread.index"
            type="button"
            class="ed-segment-item"
            :class="{ 'is-active': spread.index === spreadIndex }"
            :aria-pressed="spread.index === spreadIndex"
            :aria-label="spread.fullLabel"
            @click="goToSpread(spread.index)"
          >
            {{ spread.shortLabel }}
          </button>
        </div>

        <button
          type="button"
          class="reader-arrow"
          :aria-label="
            individualPages ? t('reader.nextPage') : t('editor.review.reader.nextSpread')
          "
          :disabled="!canGoNext"
          @click="goNext"
        >
          <Icon name="i-lucide-chevron-right" aria-hidden="true" />
        </button>
      </div>

      <div v-if="!compact" class="reader-hints">
        <p class="reader-hint">
          <kbd class="ed-key">←</kbd>
          <kbd class="ed-key">→</kbd>
          <span>{{ t('editor.review.reader.turnHint') }}</span>
        </p>
        <p v-if="!readonly" class="reader-hint">{{ t('editor.review.reader.clickHint') }}</p>
      </div>
    </div>
  </div>
</template>

<style scoped>
.reader {
  display: flex;
  flex: 1;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  flex-direction: column;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.reader.is-compact {
  flex: none;
  height: auto;
  gap: 14px;
}

.reader-stage {
  position: relative;
  display: flex;
  width: 100%;
  min-width: 0;
  min-height: 0;
  flex: 1;
  align-items: center;
  justify-content: center;
  touch-action: pan-y;
}

.reader.is-compact .reader-stage {
  flex: none;
  padding: 4px 10px 10px 4px;
}

.reader-viewport {
  position: absolute;
  inset: 6px 10px 12px 6px;
  display: flex;
  align-items: center;
  justify-content: center;
  perspective: 1400px;
}

.reader.is-compact .reader-viewport {
  position: static;
  inset: auto;
}

.book {
  position: relative;
  display: flex;
  background: #ffffff;
  box-shadow:
    0 24px 60px rgb(7 18 15 / 44%),
    0 2px 6px rgb(7 18 15 / 22%);
  transform-style: preserve-3d;
}

.reader.is-compact .book {
  box-shadow:
    0 14px 32px rgb(7 18 15 / 38%),
    0 2px 6px rgb(7 18 15 / 20%);
}

.reader-page {
  position: relative;
  display: block;
  flex: none;
  padding: 0;
  overflow: hidden;
  border: 0;
  background: #fff;
  text-align: left;
}

.book.is-front .reader-page::before {
  position: absolute;
  inset: 0 auto 0 0;
  z-index: 1;
  width: 10px;
  background: linear-gradient(to right, rgb(11 10 9 / 22%), transparent);
  content: '';
  pointer-events: none;
}

.book.is-back .reader-page::before {
  position: absolute;
  inset: 0 0 0 auto;
  z-index: 1;
  width: 10px;
  background: linear-gradient(to left, rgb(11 10 9 / 22%), transparent);
  content: '';
  pointer-events: none;
}

.reader-page::after {
  position: absolute;
  inset: 0;
  z-index: 3;
  box-shadow: inset 0 0 0 0 transparent;
  content: '';
  pointer-events: none;
  transition: box-shadow 160ms ease;
}

.reader-page:not(.is-readonly):hover::after {
  box-shadow: inset 0 0 0 2px var(--mc-accent);
}

.reader-page:focus-visible {
  outline: 0;
}

.reader-page:focus-visible::after {
  box-shadow:
    inset 0 0 0 2px var(--mc-accent),
    inset 0 0 0 3px var(--mc-ink);
}

.page-edit-badge {
  position: absolute;
  right: 8px;
  bottom: 8px;
  z-index: 4;
  padding: 4px 8px;
  border-radius: 4px;
  background: var(--mc-accent);
  color: var(--mc-ink);
  font-family: var(--mc-font-mono);
  font-size: 11px;
  font-weight: 600;
  line-height: 13px;
  opacity: 0;
  pointer-events: none;
  transform: translateY(3px);
  transition:
    opacity 160ms ease,
    transform 160ms ease;
}

.reader-page:hover .page-edit-badge,
.reader-page:focus-visible .page-edit-badge {
  opacity: 1;
  transform: translateY(0);
}

.spine-gutter {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 50%;
  z-index: 2;
  width: 28px;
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

/* Page-turn transitions */

.flip-forward-leave-active,
.flip-backward-leave-active {
  transition:
    transform 130ms ease-in,
    opacity 130ms ease-in;
}

.flip-forward-enter-active,
.flip-backward-enter-active {
  transition:
    transform 190ms cubic-bezier(0.22, 1, 0.36, 1),
    opacity 190ms ease-out;
}

.flip-forward-leave-to {
  opacity: 0;
  transform: translateX(-14px) rotateY(-10deg) scale(0.985);
}

.flip-forward-enter-from {
  opacity: 0;
  transform: translateX(18px) rotateY(10deg) scale(0.985);
}

.flip-backward-leave-to {
  opacity: 0;
  transform: translateX(14px) rotateY(10deg) scale(0.985);
}

.flip-backward-enter-from {
  opacity: 0;
  transform: translateX(-18px) rotateY(-10deg) scale(0.985);
}

/* Phone reader */
.reader.is-single {
  gap: 4px;
}

.is-single .reader-stage {
  align-self: stretch;
  overflow: hidden;
  touch-action: none;
  user-select: none;
}

.is-single .reader-stage.is-zoomed {
  cursor: grab;
}

.is-single .reader-stage:focus-visible {
  outline: 2px solid var(--mc-mat-text);
  outline-offset: -2px;
}

.is-single .reader-viewport {
  inset: 0;
}

.is-single .book {
  flex: none;
}

.phone-controls {
  display: flex;
  width: 100%;
  max-width: 364px;
  flex-wrap: wrap;
  justify-content: space-between;
  padding: 0 8px 8px;
}

.phone-controls .reader-controls {
  width: auto;
  gap: 2px;
  font: 600 13px var(--mc-font-mono);
  white-space: nowrap;
}

.phone-controls .reader-arrow {
  width: 44px;
  height: 44px;
}

.phone-controls .reader-arrow .iconify {
  width: 20px;
  height: 20px;
}

.phone-controls .zoom-reset {
  width: 54px;
  padding: 0;
  font: inherit;
}

.phone-controls .zoom-reset:disabled {
  border-color: transparent;
  background: transparent;
  opacity: 1;
}

.reader-count {
  min-width: 50px;
  text-align: center;
}

@media (orientation: landscape) and (min-width: 540px) {
  .reader.is-single {
    flex-direction: row;
  }

  .phone-controls {
    width: auto;
    flex-direction: column;
    gap: 12px;
    padding: 0 12px 0 0;
  }
}

/* Footer controls */

.reader-footer {
  display: flex;
  width: 100%;
  flex: none;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}

.reader-meta {
  display: flex;
  align-items: baseline;
  gap: 10px;
  font-size: 13px;
  line-height: 16px;
}

.reader-spread-title {
  color: var(--mc-mat-text);
  font-weight: 700;
}

.reader-spread-position {
  color: var(--mc-mat-muted);
  font-family: var(--mc-font-mono);
  font-size: 11.5px;
  line-height: 14px;
}

.reader-controls {
  display: flex;
  width: 100%;
  max-width: 460px;
  align-items: center;
  justify-content: center;
  gap: 8px;
}

.reader-arrow {
  display: grid;
  flex: none;
  width: 34px;
  height: 34px;
  place-items: center;
  border: 1px solid var(--mc-mat-line);
  border-radius: 4px;
  background: rgb(19 43 37 / 36%);
  color: var(--mc-mat-text);
  transition:
    border-color 160ms ease,
    background 160ms ease;
}

.reader-arrow:hover:not(:disabled) {
  border-color: var(--mc-mat-text);
  background: rgb(234 241 237 / 10%);
}

.reader-arrow:disabled {
  opacity: 0.38;
}

.reader-arrow .iconify {
  width: 16px;
  height: 16px;
}

.reader-steps {
  min-width: 0;
  flex: 1;
}

.reader-steps .ed-segment-item {
  display: block;
  min-width: 0;
  padding: 6px 6px;
  overflow: hidden;
  text-align: center;
  text-overflow: ellipsis;
}

.is-pages .reader-steps .ed-segment-item:is(:first-child, :last-child) {
  flex: 0 0 auto;
}

.reader-hints {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 18px;
  min-height: 22px;
}

.reader-hint {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin: 0;
  color: var(--mc-mat-muted);
  font-size: 12px;
  line-height: 16px;
}

.reader.is-compact .reader-controls {
  gap: 6px;
}

.reader.is-compact .reader-arrow {
  width: 36px;
  height: 36px;
}

.reader.is-compact .reader-steps .ed-segment-item {
  padding: 7px 4px;
  font-size: 12px;
}

@media (max-width: 440px) {
  .reader-footer.is-pages {
    display: grid;
    grid-template-columns: auto 1fr auto;
  }

  .is-pages .reader-meta {
    grid-area: 1 / 2;
    justify-content: center;
  }

  .is-pages .reader-controls {
    display: contents;
  }

  .is-pages .reader-steps {
    grid-area: 2 / 1 / 3 / -1;
  }
}

@media (max-width: 380px) {
  .reader.is-compact .reader-steps .ed-segment-item {
    padding: 7px 2px;
    font-size: 11px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .flip-forward-leave-active,
  .flip-forward-enter-active,
  .flip-backward-leave-active,
  .flip-backward-enter-active,
  .reader-page::after,
  .page-edit-badge,
  .reader-arrow {
    transition-duration: 0ms !important;
  }

  .flip-forward-leave-to,
  .flip-forward-enter-from,
  .flip-backward-leave-to,
  .flip-backward-enter-from {
    transform: none !important;
  }
}
</style>
