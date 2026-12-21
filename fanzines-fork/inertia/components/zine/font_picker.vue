<script setup lang="ts">
import {
  computed,
  inject,
  nextTick,
  onScopeDispose,
  ref,
  shallowReactive,
  shallowRef,
  useId,
  watch,
} from 'vue'
import { usePage } from '@inertiajs/vue3'
import type { Data } from '@generated/data'
import { usePwa } from '~/composables/use_pwa'
import { privateEditor, privateFontLibrary, privateTabLocked } from '~/utils/draft_session'
import {
  customFamilies,
  matchingFace,
  sameStyle,
  loadLibraryFont,
  readFontPage,
  readFontStyles,
} from '~/utils/font_library'
import type { CSSProperties } from 'vue'
import { useFloatingMenu } from '~/composables/use_floating_menu'
import { useI18n } from '~/composables/use_i18n'
import { useZineToast } from '~/composables/use_zine_toast'
import { FanzineFileError } from '~/utils/fanzine_format'
import { exportErrorKey } from '~/utils/fanzine_browser'
import { isBundledFont } from '~/utils/bundled_fonts'
import type { FontOption, TextElement } from '~/types/zine'
import { ZINE_FONTS, ZINE_FONT_GROUPS, getFontCssStack } from '~/utils/zine_fonts'
import { editorDraftKey, useZineStore } from '~/composables/use_zine_store'
import MyFonts from '~/components/zine/my_fonts.vue'
import Icon from '~/components/ui/icon.vue'

const VIEWPORT_PAD = 8
const OFFSET = 4
const MAX_MENU_HEIGHT = 440

const props = defineProps<{
  label: string
  element: TextElement
}>()
const model = computed(() => props.element.fontFamily)

const { t, locale } = useI18n()
const draft = inject(editorDraftKey)!
const toast = useZineToast()
const id = useId()
const listboxId = `${id}-listbox`

const triggerRef = ref<HTMLButtonElement | null>(null)
const menuRef = ref<HTMLElement | null>(null)
const activeIndex = ref(0)
const menuStyle = ref<CSSProperties>({})

const {
  state,
  selectedElement,
  documentGeneration,
  updateElement,
  applyCustomFont,
  hasPendingFont: pending,
} = useZineStore()
const page = usePage()
const account = computed(() => page.props.user?.id)
const { isOffline } = usePwa()
const library = shallowRef<Data.FontFile[]>([])
const owner = computed(() =>
  privateTabLocked.value || isOffline.value ? undefined : account.value
)
const loadedStyles = shallowReactive(new Map<string, Data.FontFile[]>())
const nextPage = ref<number>()
const moreRef = ref<HTMLButtonElement>()
const pageError = ref(false)
const loadingPage = ref(false)
const stylesError = ref(false)
const retryStyles = ref(0)
const refresh = ref(0)
const managing = ref(false)
const failed = shallowRef<
  | { reason: 'search'; family: FontOption }
  | { reason: 'face'; family: FontOption; source?: Data.FontFile; name: string }
>()
let selection: { controller: AbortController; embedded: boolean } | undefined
let directoryRequest: AbortController | undefined

type Option = { family: FontOption; name?: string; source?: Data.FontFile }
const custom = computed(() =>
  customFamilies(state.value.fonts ?? [], [
    ...library.value,
    ...Array.from(loadedStyles.values()).flat(),
  ])
)
const styles = computed(() =>
  custom.value.find((faces) => faces.some((face) => face.ref === model.value))
)
const selectedFace = computed(() => styles.value?.find((face) => face.ref === model.value))
const selectedName = computed(() => {
  const face = selectedFace.value
  return face ? `${face.family} ${face.style}` : model.value
})
const currentStyle = computed(() => {
  const { fontStyle } = props.element
  return (
    selectedFace.value ?? {
      style: fontStyle === 'normal' ? 'Regular' : fontStyle,
      weight: fontStyle === 'bold' ? 700 : 400,
    }
  )
})
const groups = computed(() => {
  const bundled: Option[] = []
  const personal: Option[] = []
  for (const faces of custom.value) {
    const face =
      faces.find((item) => item.ref === model.value) ?? matchingFace(faces, currentStyle.value)
    const options = faces.some((item) => !item.source) ? bundled : personal
    options.push({ family: face.ref, name: face.family, source: face.source })
  }
  const result: { category: string; fonts: readonly Option[] }[] = []
  if (bundled.length) result.push({ category: 'bundled', fonts: bundled })
  if (personal.length) result.push({ category: 'library', fonts: personal })
  result.push(...ZINE_FONT_GROUPS)
  return result
})
const families = computed(() =>
  groups.value.flatMap((group) => group.fonts.map((font: Option) => font.family))
)

function changeStyle(event: Event) {
  const select = event.target as HTMLSelectElement
  const face = styles.value?.find((item) => item.ref === select.value)
  // The chosen face is still pending. Keep showing the applied style until it loads.
  select.value = model.value
  if (!face) return
  void selectFont(face.ref, face.source)
}

function labelForCategory(category: string) {
  if (category === 'bundled') return t('editor.inspector.bundledFonts')
  if (category === 'library') return t('editor.myFonts.title')
  return t(`editor.inspector.fontCategories.${category}`)
}
const activeCategoryLabel = computed(() =>
  labelForCategory(isBundledFont(model.value) ? 'bundled' : ZINE_FONTS[model.value]?.category)
)

function getOptionElements(): HTMLButtonElement[] {
  return Array.from(menuRef.value?.querySelectorAll<HTMLButtonElement>('[role="option"]') ?? [])
}

function updatePosition() {
  const trigger = triggerRef.value
  const menu = menuRef.value
  if (!trigger || !menu) return

  const rect = trigger.getBoundingClientRect()
  const spaceBelow = window.innerHeight - rect.bottom - OFFSET - VIEWPORT_PAD
  const spaceAbove = rect.top - OFFSET - VIEWPORT_PAD
  const openAbove = spaceBelow < 220 && spaceAbove > spaceBelow
  const available = Math.max(120, Math.min(MAX_MENU_HEIGHT, openAbove ? spaceAbove : spaceBelow))
  const width = Math.round(rect.width)
  const left = Math.round(
    Math.min(
      Math.max(VIEWPORT_PAD, rect.left),
      Math.max(VIEWPORT_PAD, window.innerWidth - width - VIEWPORT_PAD)
    )
  )

  if (openAbove) {
    const bottom = Math.round(window.innerHeight - rect.top + OFFSET)
    menuStyle.value = {
      left: `${left}px`,
      bottom: `${bottom}px`,
      width: `${width}px`,
      maxHeight: `${Math.round(available)}px`,
    }
    return
  }

  const top = Math.round(rect.bottom + OFFSET)
  menuStyle.value = {
    left: `${left}px`,
    top: `${top}px`,
    width: `${width}px`,
    maxHeight: `${Math.round(available)}px`,
  }
}

function focusOption(index: number) {
  const options = getOptionElements()
  if (options.length === 0) return

  const clamped = ((index % options.length) + options.length) % options.length
  activeIndex.value = clamped
  const option = options[clamped]
  option?.focus()
  option?.scrollIntoView({ block: 'nearest' })
}

const { open, toggle, close } = useFloatingMenu({
  triggerRef,
  menuRef,
  updatePosition,
  onOpen: () => {
    const selectedIndex = families.value.indexOf(model.value)
    activeIndex.value = selectedIndex >= 0 ? selectedIndex : 0
    focusOption(activeIndex.value)
  },
})

const showLibrary = computed(
  () => open.value || pending.value || !!failed.value || isBundledFont(model.value)
)
// The directory is private to this picker. A new upload can change both
// the family order and the matching styles for the current text.
watch([owner, refresh], ([, version], [, previous]) => {
  library.value = []
  loadedStyles.clear()
  // Connectivity changes invalidate library reads, but a face already in the
  // document can finish its archive check offline.
  if (!selection?.embedded || version !== previous) cancelSelection()
})

watch([open, owner, refresh], ([show, userId], _, cleanup) => {
  loadingPage.value = false
  pageError.value = false
  if (!show || !userId) return
  const request = new AbortController()
  directoryRequest = request
  cleanup(() => request.abort())
  // Uploads in another tab can shift page boundaries. Keep the old list until page one arrives.
  nextPage.value = 1
  void loadPage()
})

async function loadPage() {
  const pageNumber = nextPage.value
  const userId = owner.value
  const signal = directoryRequest?.signal
  if (!pageNumber || !userId || !signal || signal.aborted || loadingPage.value) return
  loadingPage.value = true
  const previous = families.value
  try {
    const { data, metadata } = await readFontPage(userId, pageNumber, signal, { families: true })
    if (signal.aborted) return
    pageError.value = false
    nextPage.value = metadata.currentPage < metadata.lastPage ? metadata.currentPage + 1 : undefined
    library.value = pageNumber === 1 ? data : [...library.value, ...data]
    await nextTick()
    if (signal.aborted) return
    const focused = getOptionElements().findIndex((option) => option === document.activeElement)
    if (focused >= 0) activeIndex.value = focused
    else
      focusOption(
        Math.max(
          0,
          families.value.findIndex((font) => !previous.includes(font))
        )
      )
  } catch {
    if (!signal.aborted) pageError.value = true
  } finally {
    if (!signal.aborted) loadingPage.value = false
  }
}

async function loadStyles(family: string, signal: AbortSignal) {
  if (!owner.value || loadedStyles.has(family)) return
  const faces = await readFontStyles(owner.value, family, library.value, signal)
  if (signal.aborted) return
  loadedStyles.set(family, faces)
}

// An exact match can be applied immediately. Fill its style menu separately,
// including when the selected face came from a portable file.
watch(
  [() => selectedFace.value?.family, owner, refresh, retryStyles],
  async ([family], _, cleanup) => {
    stylesError.value = false
    if (!family) return
    const request = new AbortController()
    cleanup(() => request.abort())
    try {
      await loadStyles(family, request.signal)
    } catch {
      if (!request.signal.aborted) stylesError.value = true
    }
  },
  { immediate: true }
)

watch(
  [showLibrary, managing, account, owner, library, () => loadedStyles.size],
  () => {
    // The upload dialog keeps local files and confirmations across a disconnect.
    privateFontLibrary.value = Boolean(
      (managing.value && account.value) ||
      (owner.value && (showLibrary.value || library.value.length || loadedStyles.size))
    )
  },
  { immediate: true }
)

function cancelSelection() {
  selection?.controller.abort()
  selection = undefined
  failed.value = undefined
  pending.value = false
}

function retry() {
  const choice = failed.value
  if (choice?.reason === 'face') {
    void selectFont(choice.family, choice.source)
    return
  }
  if (choice) void selectFont(choice.family, undefined, true)
  else retryStyles.value++
}

watch(
  [account, privateTabLocked, documentGeneration, () => selectedElement.value?.id],
  () => {
    close()
    cancelSelection()
  },
  { flush: 'sync' }
)
onScopeDispose(() => {
  privateFontLibrary.value = false
  cancelSelection()
})

async function selectFont(family: FontOption, source?: Data.FontFile, matchStyle = false) {
  if (failed.value) triggerRef.value?.focus()
  cancelSelection()
  close(true)
  if (family === model.value) return
  if (!isBundledFont(family)) {
    const style = selectedFace.value?.style.toLowerCase()
    const fontStyle = style === 'bold' || style === 'italic' ? style : props.element.fontStyle
    updateElement(props.element.id, { fontFamily: family, fontStyle })
    return
  }
  const choice = { controller: new AbortController(), embedded: false }
  selection = choice
  const { signal } = choice.controller
  pending.value = true
  try {
    if (matchStyle) {
      const faces = custom.value.find((items) => items.some((item) => item.ref === family))
      if (!faces) throw new Error('Missing family')
      let match = matchingFace(faces, currentStyle.value)
      if (!sameStyle(match, currentStyle.value)) {
        try {
          await loadStyles(match.family, signal)
        } catch {
          if (!signal.aborted) failed.value = { family, reason: 'search' }
          return
        }
        if (signal.aborted) return
        const complete = custom.value.find((items) => items.some((item) => item.ref === family))
        if (!complete) throw new Error('Missing family')
        match = matchingFace(complete, currentStyle.value)
      }
      family = match.ref
      source = match.source
    }
    const embedded = state.value.fonts?.find((item) => item.ref === family)
    choice.embedded = !!embedded
    const font = embedded ?? (source && (await loadLibraryFont(source, signal)))
    if (!font) throw new Error('Missing face')
    await applyCustomFont(font, signal, locale.value, draft)
    if (!signal.aborted && source) privateEditor.value = true
  } catch (error) {
    if (signal.aborted) return
    if (error instanceof FanzineFileError) {
      toast.add({ color: 'warning', title: t(exportErrorKey(error)) })
      return
    }
    const face = source ?? state.value.fonts?.find((item) => item.ref === family)?.record
    failed.value = {
      family,
      source,
      reason: 'face',
      name: face ? `${face.family} ${face.style}` : family,
    }
  } finally {
    if (!signal.aborted) {
      selection = undefined
      pending.value = false
    }
    if (!signal.aborted && failed.value && !triggerRef.value?.getClientRects().length) {
      toast.add({ color: 'error', title: failureMessage.value })
    }
  }
}

const failureMessage = computed(() =>
  failed.value?.reason === 'face'
    ? t('editor.export.fontFailed', { font: failed.value.name })
    : t('editor.myFonts.failed')
)

function handleTriggerKeydown(event: KeyboardEvent) {
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
  event.preventDefault()
  open.value = true
}

function handleMenuKeydown(event: KeyboardEvent) {
  if (!open.value) return

  if (event.key === 'ArrowDown') {
    event.preventDefault()
    focusOption(activeIndex.value + 1)
    return
  }

  if (event.key === 'ArrowUp') {
    event.preventDefault()
    focusOption(activeIndex.value - 1)
    return
  }

  if (event.key === 'Home') {
    event.preventDefault()
    focusOption(0)
    return
  }

  if (event.key === 'End') {
    event.preventDefault()
    focusOption(families.value.length - 1)
    return
  }

  if (event.key === 'Tab') {
    if (!event.shiftKey && moreRef.value && event.target !== moreRef.value) {
      event.preventDefault()
      moreRef.value.focus()
      return
    }
    if (event.shiftKey && event.target === moreRef.value) {
      event.preventDefault()
      focusOption(activeIndex.value)
      return
    }
    close(true)
  }
}
</script>

<template>
  <div class="font-picker ph-no-capture ph-block">
    <button
      ref="triggerRef"
      type="button"
      class="trigger"
      :class="{ 'is-open': open }"
      aria-haspopup="listbox"
      :aria-expanded="open"
      :aria-controls="listboxId"
      :aria-label="`${label}: ${selectedName}`"
      @click="toggle"
      @keydown="handleTriggerKeydown"
    >
      <span class="trigger-main">
        <span
          class="trigger-name"
          :class="{ 'is-bundled': selectedFace }"
          :style="{ fontFamily: getFontCssStack(model) }"
        >
          {{ selectedName }}
        </span>
        <span class="trigger-category">{{ activeCategoryLabel }}</span>
      </span>
      <Icon name="i-lucide-chevron-down" class="trigger-caret" aria-hidden="true" />
    </button>

    <label v-if="styles" class="ed-field style-picker">
      <span class="ed-field-label">{{ t('editor.inspector.style') }}</span>
      <select :value="model" @change="changeStyle">
        <option v-for="face in styles" :key="face.ref" :value="face.ref">{{ face.style }}</option>
      </select>
      <Icon name="i-lucide-chevron-down" class="trigger-caret" aria-hidden="true" />
    </label>

    <MyFonts v-model:open="managing" @changed="refresh++" />
    <p v-if="pending" role="status">{{ t('editor.myFonts.busy') }}</p>
    <div v-else-if="failed || stylesError" role="alert">
      <p>{{ failureMessage }}</p>
      <button type="button" class="ed-btn-line" @click="retry">
        {{ t('zines.recovery.retry') }}
      </button>
    </div>

    <Teleport v-if="open" to="body">
      <div
        ref="menuRef"
        class="font-picker-menu ed-light ph-no-capture ph-block"
        data-text-edit-keep-open
        :style="menuStyle"
        @keydown="handleMenuKeydown"
      >
        <div :id="listboxId" role="listbox" class="font-picker-list ed-scroll" :aria-label="label">
          <div
            v-for="group in groups"
            :key="group.category"
            class="font-picker-group"
            role="group"
            :aria-labelledby="`${id}-cat-${group.category}`"
          >
            <span :id="`${id}-cat-${group.category}`" class="font-picker-category">
              {{ labelForCategory(group.category) }}
            </span>
            <button
              v-for="font in group.fonts"
              :key="font.name ?? font.family"
              type="button"
              role="option"
              class="font-picker-option"
              :class="{
                'is-active': model === font.family,
                'is-bundled': group.category === 'bundled',
              }"
              :aria-selected="model === font.family"
              :tabindex="families.indexOf(font.family) === activeIndex ? 0 : -1"
              :style="font.source ? undefined : { fontFamily: getFontCssStack(font.family) }"
              @mouseenter="activeIndex = families.indexOf(font.family)"
              @click="selectFont(font.family, font.source, true)"
            >
              <span class="font-picker-name">{{ font.name ?? font.family }}</span>
              <Icon v-if="model === font.family" name="i-lucide-check" aria-hidden="true" />
            </button>
          </div>
        </div>
        <p v-if="pageError" role="alert">{{ t('editor.myFonts.failed') }}</p>
        <button
          v-if="owner && nextPage && (nextPage > 1 || pageError)"
          ref="moreRef"
          type="button"
          class="ed-btn-line"
          :aria-disabled="loadingPage"
          @click="loadPage"
        >
          {{
            loadingPage
              ? t('editor.myFonts.busy')
              : pageError
                ? t('zines.recovery.retry')
                : t('editor.myFonts.more')
          }}
        </button>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.font-picker {
  position: relative;
}

.style-picker {
  margin-top: 6px;
  min-height: 40px;
}

.trigger {
  display: flex;
  width: 100%;
  min-height: 40px;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 4px 10px;
  border: 1px solid var(--mc-line);
  border-radius: 4px;
  background: var(--mc-bg);
  color: var(--mc-ink);
  text-align: left;
  cursor: pointer;
  transition: border-color 160ms ease;
}

.trigger:hover,
.trigger.is-open {
  border-color: var(--mc-ink);
}

.trigger-main {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 2px 8px;
}

.trigger-name {
  min-width: 0;
  overflow: hidden;
  font-size: 15px;
  line-height: 1.15;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.trigger-category {
  color: var(--mc-muted);
  font-family: var(--mc-font-mono);
  font-size: 12px;
  font-weight: 500;
  line-height: 14px;
}

.trigger-caret {
  flex: none;
  width: 15px;
  height: 15px;
  color: var(--mc-muted);
  transition: transform 160ms ease;
}

.trigger.is-open .trigger-caret {
  transform: rotate(180deg);
}
</style>

<style>
.font-picker-menu {
  position: fixed;
  z-index: 70;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 6px;
  border: 1px solid var(--mc-line);
  border-radius: 6px;
  background: var(--mc-bg);
  box-shadow: 0 12px 32px rgb(21 23 22 / 14%);
  color: var(--mc-ink);
  font-family: var(--mc-font-ui);
}

.font-picker-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  overflow-y: auto;
}

.font-picker-group {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.font-picker-category {
  padding: 4px 8px 2px;
  color: var(--mc-muted);
  font-family: var(--mc-font-mono);
  font-size: 12px;
  font-weight: 500;
  letter-spacing: 0.06em;
  line-height: 14px;
  text-transform: uppercase;
}

.font-picker-option {
  display: flex;
  width: 100%;
  flex: none;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  height: 32px;
  padding: 0 8px;
  border: 1px solid transparent;
  border-radius: 4px;
  background: transparent;
  color: var(--mc-ink);
  font-size: 15px;
  line-height: 1;
  text-align: left;
  cursor: pointer;
}

.font-picker-option:hover,
.font-picker-option:focus-visible {
  background: var(--mc-surface);
  outline: none;
}

.font-picker-option:focus-visible {
  border-color: var(--mc-ink);
}

.font-picker-option.is-active {
  border-color: var(--mc-line);
  background: var(--mc-surface);
  font-weight: 600;
}

.font-picker-option.is-bundled,
.trigger-name.is-bundled {
  font-weight: normal;
  font-synthesis: none;
}

.font-picker-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.font-picker-option .iconify {
  flex: none;
  width: 15px;
  height: 15px;
  color: var(--mc-accent);
}
</style>
