<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { useDialog } from '~/composables/use_dialog'
import { useI18n } from '~/composables/use_i18n'
import HouseZinePage, { type HousePageNumber } from '~/components/house_zine_page.vue'
import HomeSampleBook from '~/components/home_sample_book.vue'
import HomeSampleFold from '~/components/home_sample_fold.vue'
import LocalizedLink from '~/components/localized_link.vue'
import Icon from '~/components/ui/icon.vue'

const props = defineProps<{ compact: boolean; downloading: boolean }>()
defineEmits<{ download: [] }>()
const { t } = useI18n()
const steps = ['pliego', 'doblar', 'cortar', 'leer'] as const
const spreads = ['cover', 'spread23', 'spread45', 'spread67', 'back'] as const
const mode = ref<'preview' | 'reader' | 'guide'>('preview')
const expanded = ref(false)
const step = ref(0)
const currentStep = computed(() => steps[step.value]!)
const page = ref<HousePageNumber>(1)
const position = computed(() => (props.compact ? page.value - 1 : Math.floor(page.value / 2)))
const last = computed(() => (props.compact ? 7 : spreads.length - 1))
const pageLabel = computed(() =>
  props.compact
    ? t('home.stage.reader.page', { page: page.value })
    : t(`home.stage.reader.${spreads[position.value]}`)
)
const panel = useTemplateRef('panel')
const preview = useTemplateRef('preview')
const foldButton = useTemplateRef('foldButton')
const dialog = computed({
  get: () => props.compact && mode.value !== 'preview',
  set: (open) => {
    if (!open) close()
  },
})
useDialog(dialog, panel)

function focusPanel() {
  if (!panel.value) return
  panel.value.scrollTop = 0
  panel.value.focus({ preventScroll: true })
}

function openReader() {
  page.value = 1
  mode.value = 'reader'
  nextTick(focusPanel)
}

function openGuide(index = 0) {
  expanded.value = false
  step.value = index
  mode.value = 'guide'
  nextTick(focusPanel)
}

function close() {
  const wasGuide = mode.value === 'guide'
  expanded.value = false
  mode.value = 'preview'
  if (window.location.hash === '#' + t('home.anchors.how')) {
    window.history.replaceState(
      window.history.state,
      '',
      window.location.pathname + window.location.search
    )
  }
  nextTick(() => {
    const trigger = wasGuide ? foldButton.value : preview.value
    trigger?.focus({ preventScroll: true })
  })
}

function syncHash() {
  if (window.location.hash === '#' + t('home.anchors.how')) openGuide(1)
}

onMounted(() => {
  syncHash()
  window.addEventListener('hashchange', syncHash)
})
onBeforeUnmount(() => window.removeEventListener('hashchange', syncHash))
watch(
  () => props.compact,
  () => {
    expanded.value = false
    if (mode.value !== 'preview') nextTick(focusPanel)
  }
)

function turn(index: number) {
  if (index < 0 || index > last.value) return
  page.value = (props.compact ? index + 1 : Math.max(1, index * 2)) as HousePageNumber
}

function move(direction: 1 | -1) {
  if (mode.value === 'reader') {
    turn(position.value + direction)
    return
  }
  const next = step.value + direction
  if (next === steps.length) return openReader()
  if (next >= 0) step.value = next
}

function onKeydown(event: KeyboardEvent) {
  if (mode.value === 'preview' || event.altKey || event.metaKey || event.ctrlKey) return
  if (!['Escape', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
  event.preventDefault()
  event.stopPropagation()
  if (event.key === 'Escape') {
    if (expanded.value) expanded.value = false
    else close()
    return
  }
  if (event.key === 'Home' || event.key === 'End') {
    if (mode.value === 'reader') turn(event.key === 'Home' ? 0 : last.value)
    else step.value = event.key === 'Home' ? 0 : steps.length - 1
    return
  }
  move(event.key === 'ArrowRight' ? 1 : -1)
}

let start: { id: number; x: number; y: number } | undefined
function startGesture(event: PointerEvent) {
  if (!event.isPrimary || event.button !== 0) return
  start = { id: event.pointerId, x: event.clientX, y: event.clientY }
  const target = event.currentTarget as HTMLElement
  target.setPointerCapture(event.pointerId)
  panel.value?.focus({ preventScroll: true })
}

function finishGesture(event: PointerEvent) {
  if (!start || start.id !== event.pointerId) return
  const dx = event.clientX - start.x
  const dy = event.clientY - start.y
  start = undefined
  if (Math.abs(dx) > 30 && Math.abs(dx) > Math.abs(dy) * 1.2) {
    move(dx < 0 ? 1 : -1)
    return
  }
  if (Math.abs(dx) > 9 || Math.abs(dy) > 9) return
  if (mode.value === 'guide' || page.value === 1) return move(1)
  if (page.value === 8) return move(-1)
  const bounds = (event.currentTarget as HTMLElement).getBoundingClientRect()
  const fraction = (event.clientX - bounds.left) / bounds.width
  const previousZone = props.compact ? 0.34 : 0.5
  move(fraction < previousZone ? -1 : 1)
}
</script>

<template>
  <div class="sample" :class="{ dialog, expanded }">
    <div
      ref="panel"
      class="sample-inner"
      :role="dialog ? 'dialog' : 'group'"
      :aria-modal="dialog || undefined"
      :aria-label="mode === 'guide' ? t('home.nav.how') : t('home.stage.reader.issue')"
      tabindex="-1"
      @keydown="onKeydown"
    >
      <div v-if="mode === 'preview'" class="preview">
        <div class="art" aria-hidden="true">
          <div class="spread">
            <HouseZinePage :page-number="6" size="preview" />
            <HouseZinePage :page-number="7" size="preview" />
          </div>
          <div class="cover">
            <HouseZinePage :page-number="1" size="preview" />
          </div>
        </div>
        <button ref="preview" type="button" class="read" @click="openReader">
          <span class="tag" aria-hidden="true">{{ t('home.hero.example') }}</span>
          <span class="read-label"
            ><Icon name="i-lucide-book-open" aria-hidden="true" />{{ t('home.hero.read') }}</span
          >
        </button>
      </div>
      <template v-else>
        <div class="sample-head">
          <span v-if="compact || mode === 'reader'" class="tag">{{
            mode === 'guide' ? t('home.nav.how') : t('home.stage.reader.issue')
          }}</span>
          <button
            v-if="!compact && mode === 'reader'"
            type="button"
            class="expand"
            :aria-label="expanded ? t('home.stage.reader.restore') : t('home.stage.reader.expand')"
            @click="expanded = !expanded"
          >
            <Icon :name="expanded ? 'i-lucide-shrink' : 'i-lucide-expand'" aria-hidden="true" />
          </button>
          <button type="button" class="close" :aria-label="t('home.stage.close')" @click="close">
            <span v-if="!compact">{{ t('home.stage.close') }}</span>
            <Icon name="i-lucide-x" aria-hidden="true" />
          </button>
        </div>
        <nav v-if="mode === 'guide'" class="steps" :aria-label="t('home.stage.stepsLabel')">
          <button
            v-for="(id, i) in steps"
            :key="id"
            type="button"
            :aria-pressed="step === i"
            @click="step = i"
          >
            <span aria-hidden="true">0{{ i + 1 }}</span
            >{{ t(`home.stage.steps.${id}.label`) }}
          </button>
        </nav>
        <div v-if="mode === 'guide'" class="instructions" aria-live="polite">
          <h2>{{ t(`home.stage.steps.${currentStep}.title`) }}</h2>
          <p>{{ t(`home.stage.steps.${currentStep}.body`) }}</p>
        </div>
        <div
          class="surface"
          @pointerdown="startGesture"
          @pointerup="finishGesture"
          @pointercancel="start = undefined"
          @dragstart.prevent
        >
          <HomeSampleBook v-if="mode === 'reader'" :page="page" :compact="compact" />
          <HomeSampleFold v-else :step="currentStep" />
        </div>
        <div v-if="mode === 'reader'" class="pager">
          <button
            type="button"
            :aria-label="t(compact ? 'home.stage.reader.prevPage' : 'home.stage.reader.prev')"
            :aria-disabled="position === 0"
            @click="move(-1)"
          >
            <Icon name="i-lucide-arrow-left" aria-hidden="true" />
          </button>
          <div class="position" role="status">
            {{ pageLabel }}
            <span v-if="compact">{{ t('home.stage.reader.hint') }}</span>
          </div>
          <button
            type="button"
            :aria-label="t(compact ? 'home.stage.reader.nextPage' : 'home.stage.reader.next')"
            :aria-disabled="position === last"
            @click="move(1)"
          >
            <Icon name="i-lucide-arrow-right" aria-hidden="true" />
          </button>
        </div>
      </template>

      <div v-if="!expanded" class="sample-actions">
        <button v-if="mode !== 'guide'" ref="foldButton" type="button" @click="openGuide()">
          {{ t('home.hero.fold') }}<Icon name="i-lucide-arrow-right" aria-hidden="true" />
        </button>
        <div v-else class="advance">
          <button
            type="button"
            :aria-disabled="step === 0"
            :aria-label="t('home.stage.previous')"
            @click="move(-1)"
          >
            <Icon name="i-lucide-arrow-left" aria-hidden="true" />
            <span v-if="compact">{{ t('home.stage.previous') }}</span>
          </button>
          <button type="button" @click="move(1)">
            {{ t(`home.stage.steps.${currentStep}.cue`) }}
            <Icon name="i-lucide-arrow-right" aria-hidden="true" />
          </button>
        </div>
        <button
          v-if="!compact || mode !== 'reader'"
          class="download"
          type="button"
          :disabled="downloading"
          @click="$emit('download')"
        >
          <Icon
            :name="downloading ? 'i-lucide-loader-circle' : 'i-lucide-download'"
            aria-hidden="true"
          />
          {{ t(downloading ? 'home.hero.printingSheet' : 'home.hero.printSheet') }}
        </button>
      </div>
      <LocalizedLink v-if="dialog" class="sample-create" to="editor">
        {{ t('home.hero.cta') }}<Icon name="i-lucide-arrow-right" aria-hidden="true" />
      </LocalizedLink>
    </div>
  </div>
</template>

<style scoped>
.sample {
  min-width: 0;
  height: clamp(446px, min(48.3vw, 100svh - 104px), 696px);
  font-size: clamp(14px, 1.18vw, 17px);
}

.sample-inner {
  position: relative;
  display: flex;
  flex-direction: column;
  height: 100%;
  outline: none;
}

.sample button {
  border: 0;
  background: transparent;
}

.sample button,
.sample-create,
.read-label {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  padding: 0;
  gap: 8px;
  color: inherit;
  font-weight: 600;
  cursor: pointer;
}

.sample button:focus-visible,
.sample-create:focus-visible {
  outline: 3px solid var(--mc-accent-on-mat);
  outline-offset: 2px;
}

.sample button:is([aria-disabled='true'], :disabled) {
  cursor: default;
  opacity: 0.45;
}

.sample svg {
  flex: none;
  width: 1.13em;
  height: 1.13em;
}

.preview {
  position: relative;
  display: grid;
  place-items: center;
  flex: 1;
  container-type: size;
}

.sample .read {
  position: absolute;
  inset: 0;
  justify-content: space-between;
  align-items: start;
  font-size: clamp(14px, 1.13vw, 16px);
  cursor: zoom-in;
}

.tag {
  display: flex;
  align-items: center;
  margin-right: auto;
  min-height: 44px;
  font: 500 clamp(11px, 0.92vw, 13px)/1.4 var(--mc-font-mono);
  color: var(--mc-mat-muted);
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.art {
  position: relative;
  aspect-ratio: 752/580;
  width: min(100cqw, (100cqh - 44px) * 752 / 580);
  margin-top: 44px;
  pointer-events: none;
}

.spread,
.cover {
  position: absolute;
  transform-origin: top left;
  box-shadow:
    1px 1px #e4e0d7,
    2px 3px #cfc8ba,
    3px 4px #f4f1e8,
    2px 6px 6px #071e1977,
    3px 24px 41px #06191372;
}

.spread {
  display: grid;
  grid-template-columns: repeat(2, 50%);
  grid-template-rows: 100%;
  aspect-ratio: 148.5/105;
  left: 18.88%;
  top: 1.5%;
  width: 79.12%;
  transform: rotate(5deg);
}

.spread::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(
    90deg,
    transparent 44%,
    #0001 49%,
    #0003 50%,
    #fff1 51%,
    transparent 55%
  );
}

.cover {
  aspect-ratio: 74.25/105;
  left: 6%;
  top: 27%;
  width: 38.43%;
  transform: rotate(-7deg);
}

@media (hover: hover) {
  .read:hover .read-label,
  .sample button:not(.read, [aria-disabled='true'], :disabled):hover {
    text-decoration: underline;
    text-underline-offset: 4px;
  }
  .pager button:hover {
    background: #ffffff14;
  }
}

@media (hover: hover) and (prefers-reduced-motion: no-preference) {
  .spread,
  .cover {
    transition: transform 0.35s ease;
  }
  .preview:hover .cover {
    transform: translate(-1%, -2%) rotate(-9deg);
  }
  .preview:hover .spread {
    transform: translate(1%, 0) rotate(6deg);
  }
}

.sample-head,
.sample-actions,
.pager,
.advance {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.sample-actions {
  min-height: clamp(44px, 4vw, 58px);
}

.sample .download,
.sample .close {
  color: #d8e9e0;
  font-size: clamp(13px, 1.12vw, 16px);
  font-weight: 500;
}

.sample .close {
  margin-left: auto;
}
.sample .expand + .close {
  margin-left: 0;
}
.expand,
.advance button:first-child {
  min-width: 44px;
}

.surface {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-rows: minmax(0, 1fr);
  touch-action: pan-y pinch-zoom;
  user-select: none;
  isolation: isolate;
}

.pager {
  justify-content: center;
  padding: 4px 0 10px;
}

.pager button {
  width: 46px;
  border: 1px solid #739d8e;
  border-radius: 4px;
}

.position {
  min-width: 9em;
  text-align: center;
  font-weight: 500;
}

.expanded {
  width: min(100%, 1070px);
  height: clamp(500px, 100svh - 88px, 812px);
  margin: auto;
}

.expanded .pager {
  position: absolute;
  top: 0;
  left: 50%;
  transform: translateX(-50%);
  padding: 0;
}

.steps {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: clamp(6px, 1vw, 13px);
  width: calc(100% - 102px);
  margin-top: -44px;
}

.steps button {
  color: var(--mc-mat-muted);
  border-bottom: 1px solid #618779;
  font-size: clamp(14px, 1.25vw, 18px);
  justify-content: flex-start;
  font-weight: 500;
}

.steps span {
  font: 500 0.8em var(--mc-font-mono);
}

.steps button[aria-pressed='true'] {
  color: white;
  font-weight: 600;
  border-color: var(--mc-accent-on-mat);
  box-shadow: 0 1px var(--mc-accent-on-mat);
}
.steps button[aria-pressed='true'] span {
  color: var(--mc-accent-on-mat);
}

.instructions {
  margin: clamp(16px, 2.1vw, 30px) 0 clamp(10px, 1.2vw, 18px);
}
.instructions h2 {
  font: 700 clamp(23px, 2.5vw, 36px)/1.1 var(--mc-font-display);
  letter-spacing: -0.02em;
}
.instructions p {
  margin-top: clamp(6px, 0.8vw, 12px);
  font-size: clamp(14px, 1.25vw, 18px);
  line-height: 1.4;
  color: #dce9e2;
}

@media (max-width: 760px), (max-width: 960px) and (max-height: 520px) {
  .sample {
    height: auto;
    font-size: clamp(13px, 3.85vw, 15px);
  }

  .sample .preview {
    container-type: normal;
    margin-bottom: 11px;
  }
  .sample .art {
    aspect-ratio: 350/305;
    margin: 0;
    width: 100%;
  }
  .sample .spread,
  .sample .cover {
    box-shadow:
      0 1px #e4e0d7,
      1px 2px #cfc8ba,
      1.5px 3px #f4f1e8,
      1px 5px 4px #071e1977,
      2px 14px 19px #06191372;
  }
  .sample .spread {
    top: 3%;
  }
  .sample .cover {
    left: 3.7%;
    top: 27.2%;
    width: 40.6%;
  }
  .sample .read .tag {
    display: none;
  }
  .sample .read-label {
    position: absolute;
    right: 0;
    bottom: 7%;
    width: 44%;
    font-size: clamp(13px, 3.8vw, 16px);
  }

  .sample .sample-actions {
    gap: 8px;
    padding-top: 10px;
    border-top: 1px solid var(--mc-mat-line);
  }

  .sample .download {
    font-size: clamp(12.5px, 3.6vw, 14px);
  }
  .sample .sample-actions button {
    gap: 5px;
    line-height: 1.25;
  }
}

.dialog {
  aspect-ratio: 350/370;
  width: 100%;
}
.dialog .sample-inner {
  --gutter: 5vw;
  position: fixed;
  z-index: 50;
  inset: 0;
  height: auto;
  padding: 0 var(--gutter) max(20px, env(safe-area-inset-bottom));
  overflow-y: auto;
  overscroll-behavior: contain;
  background-color: var(--mc-mat);
  background-image: var(--grid);
  background-size: 32px 32px;
}

.dialog .sample-head {
  position: sticky;
  top: 0;
  z-index: 1;
  margin: 0 calc(-1 * var(--gutter)) 16px;
  padding: 0 var(--gutter);
  min-height: 58px;
  color: var(--mc-ink);
  background: white;
}
.dialog .tag {
  font: 700 20px/1.1 var(--mc-font-display);
  color: inherit;
  letter-spacing: -0.02em;
  text-transform: none;
}
.dialog .close {
  min-width: 44px;
  margin-right: -9px;
  color: inherit;
  font-size: 20px;
}
.dialog .steps {
  width: 100%;
  margin: 0;
}
.dialog .steps button {
  justify-content: center;
  gap: 4px;
}
.dialog .instructions h2 {
  font-size: clamp(25px, 7vw, 32px);
}
.dialog .instructions p {
  font-size: 16px;
}
.dialog .surface {
  min-height: 200px;
}
.dialog .pager {
  justify-content: space-between;
  padding: 15px 0 4px;
}
.dialog .position span {
  display: block;
  color: var(--mc-mat-muted);
  font-size: 13px;
}
.dialog .sample-actions {
  flex-shrink: 0;
  flex-direction: column;
  padding: 0;
  border: 0;
  gap: 0;
}
.dialog .advance {
  width: 100%;
}
.sample-create {
  margin-top: 8px;
  min-height: 52px;
  color: var(--mc-ink);
  background: var(--mc-accent);
  border-radius: 4px;
  font-size: 17px;
}

@media (max-width: 350px) {
  .sample .download svg,
  .steps span {
    display: none;
  }
}
@media (max-height: 680px) and (orientation: portrait) {
  .dialog .sample-inner {
    padding-bottom: max(8px, env(safe-area-inset-bottom));
  }
  .dialog .sample-head {
    min-height: 48px;
    margin-bottom: 4px;
  }
  .dialog .instructions {
    margin: 10px 0;
  }
  .dialog .instructions h2 {
    font-size: 21px;
  }
  .dialog .instructions p {
    font-size: 14px;
  }
  .dialog .surface {
    min-height: 172px;
  }
  .sample-create {
    margin-top: 0;
    min-height: 46px;
  }
}
@media (max-height: 520px) and (min-aspect-ratio: 3/2) {
  .dialog .sample-inner {
    --gutter: 3vw;
    display: grid;
    grid-template-columns: 1fr 1fr;
    grid-template-rows: auto auto 1fr auto auto;
    column-gap: 3vw;
    padding-bottom: 10px;
  }
  .dialog .sample-head {
    grid-column: 1/-1;
    min-height: 46px;
    margin-bottom: 8px;
  }
  .dialog .surface {
    grid-area: 2/1/6/2;
  }
  .dialog .pager {
    grid-row: 3;
  }
  .dialog .sample-actions {
    grid-row: 4;
  }
  .sample-create {
    grid-row: 5;
    margin-top: 0;
    min-height: 44px;
  }
  .dialog .instructions {
    margin: 8px 0;
  }
  .dialog .instructions h2 {
    font-size: 21px;
  }
  .dialog .instructions p {
    font-size: 14px;
  }
}
</style>
