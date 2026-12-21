<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, watch } from 'vue'
import { usePwa } from '~/composables/use_pwa'
import { usePage } from '@inertiajs/vue3'
import type { Registry } from '@generated/registry/schema'
import { readFontPage, readLibraryFile } from '~/utils/font_library'
import type { Data } from '@generated/data'
import { client } from '~/client'
import LocalizedLink from '~/components/localized_link.vue'
import Modal from '~/components/ui/modal.vue'
import LocalFontSample from '~/components/zine/local_font_sample.vue'
import { useI18n } from '~/composables/use_i18n'
import { privateTabLocked } from '~/utils/draft_session'
import { buildJsonHeaders } from '~/utils/http'
import { sha256Hex } from '~/utils/sha256'
import { MAX_FONT_BYTES, StaticFont } from '../../../shared/fanzine/library_font.js'

type Sample = Awaited<ReturnType<typeof loadSample>>
type UploadResult = Registry['my_fonts.store']['types']['response']['data']['result']
type SelectedFont = {
  file: File
  sample?: Sample & { sha256: string }
  notices: string
  confirmed: boolean
  result?:
    | UploadResult
    | 'longNotices'
    | 'required'
    | 'invalid'
    | 'uploadFailed'
    | 'repeated'
    | 'throttled'
}

const emit = defineEmits<{ changed: [] }>()
const { t } = useI18n()
const copy = (key: string) => t(`editor.myFonts.${key}`)
const page = usePage()
const account = computed(() => page.props.user?.id)
const open = defineModel<boolean>('open', { required: true })
const { isOffline } = usePwa()
let adding = false
const library = ref<Data.FontFile[]>([])
const selection = ref<SelectedFont[]>([])
const families = computed(() => {
  const groups = new Map<string | undefined, SelectedFont[]>()
  for (const item of selection.value) {
    const key = item.sample?.familyKey
    const group = groups.get(key)
    if (group) group.push(item)
    else groups.set(key, [item])
  }
  return groups
})
const preview = shallowRef<Sample & { face: FontFace }>()
const nextPage = ref<number>()
const message = ref('')
const preparing = ref(false)
const loading = ref(false)
const busy = computed(() => preparing.value || loading.value)
const closeButton = ref<HTMLButtonElement>()
const input = ref<HTMLInputElement>()
let request: AbortController
let lookup: AbortController | undefined

const pending = computed(() => selection.value.filter(canUpload))
const storageFailures = computed(() => {
  const failed = new Map<string, SelectedFont>()
  for (const item of selection.value) {
    if (item.result === 'storage' && item.sample) failed.set(familyStyleKey(item.sample), item)
  }
  return failed
})
const canSubmit = computed(
  () => !busy.value && pending.value.length > 0 && pending.value.every((item) => item.confirmed)
)
const summary = computed(() => {
  const files = selection.value
  if (files.length < 2 || files.some((item) => !item.result)) return ''
  const added = files.filter((item) => item.result === 'created').length
  const skipped = files.filter(
    (item) => item.result === 'duplicate' || item.result === 'repeated'
  ).length
  return t('editor.myFonts.summary', { added, skipped, failed: files.length - added - skipped })
})

function canUpload({ result }: SelectedFont) {
  return (
    !result ||
    ['uploadFailed', 'throttled', 'family', 'storage', 'longNotices', 'required'].includes(result)
  )
}

function openLibrary(add: boolean) {
  adding = add
  open.value = true
}

function clearLibraryPreview() {
  if (preview.value) document.fonts.delete(preview.value.face)
  preview.value = undefined
  message.value = ''
}

function clearPreview() {
  clearLibraryPreview()
  selection.value = []
  preparing.value = false
}

watch([account, privateTabLocked], () => {
  open.value = false
})
watch(open, (active, _, cleanup) => {
  if (!active) return
  cleanup(clearPreview)
})

watch([open, isOffline], async ([active, offline], _, cleanup) => {
  if (!active || offline || !account.value) return
  request = new AbortController()
  cleanup(() => {
    request.abort()
    // A disconnect hides the library. Keep the local files and confirmations for retry.
    clearLibraryPreview()
    library.value = []
    nextPage.value = undefined
    loading.value = false
  })
  const { signal } = request
  await loadLibrary(signal)
  await nextTick()
  if (!signal.aborted && adding && document.activeElement?.matches('.my-fonts'))
    input.value?.focus()
})

async function libraryPage(signal: AbortSignal, pageNumber: number) {
  const { data, metadata } = await readFontPage(account.value!, pageNumber, signal)
  const next = metadata.currentPage < metadata.lastPage ? metadata.currentPage + 1 : undefined
  return { data, next }
}

async function loadLibrary(signal: AbortSignal, pageNumber = 1) {
  loading.value = true
  try {
    const { data, next } = await libraryPage(signal, pageNumber)
    if (signal.aborted) return
    library.value = pageNumber === 1 ? data : [...library.value, ...data]
    nextPage.value = next
  } catch {
    if (!signal.aborted) message.value = 'failed'
  } finally {
    if (!signal.aborted) loading.value = false
  }
}

async function loadSample(bytes: ArrayBuffer) {
  const metadata = new StaticFont(new Uint8Array(bytes))
  const text = await metadata.sample()
  return {
    family: metadata.family,
    style: metadata.style,
    familyKey: metadata.familyKey(),
    text,
  }
}

async function previewFont(font: Data.FontFile) {
  closeButton.value?.focus()
  const signal = request.signal
  clearLibraryPreview()
  loading.value = true
  try {
    const { data } = await readLibraryFile(font, signal)
    const sample = await loadSample(data.buffer)
    const face = await new FontFace('preview-' + crypto.randomUUID(), data).load()
    if (signal.aborted) return
    document.fonts.add(face)
    preview.value = { ...sample, face }
  } catch {
    if (!signal.aborted) message.value = 'failed'
  } finally {
    if (!signal.aborted) loading.value = false
  }
}

function familyStyleKey({ family, style }: Pick<Sample, 'family' | 'style'>) {
  return JSON.stringify([StaticFont.nameKey(family), StaticFont.nameKey(style)])
}

function largerVersion(item: SelectedFont) {
  if (item.result !== 'conflict' || !item.sample) return
  const failed = storageFailures.value.get(familyStyleKey(item.sample))
  if (failed && failed.file.size > item.file.size) return failed
}

function chooseSmallerVersion(item: SelectedFont) {
  const failed = largerVersion(item)
  if (!failed || busy.value) return
  // Only one version can be pending. Each file keeps its own notices and permission.
  failed.result = 'conflict'
  item.result = undefined
  item.confirmed = false
  closeButton.value?.focus()
}

function matchLibraryStyles(items: SelectedFont[], fonts: Data.FontFile[]) {
  const existing = new Set(fonts.map((font) => font.sha256))
  const styles = new Set(fonts.map(familyStyleKey))
  for (const item of items) {
    if (!item.sample || item.result === 'created') continue
    if (existing.has(item.sample.sha256)) item.result = 'duplicate'
    else if (!item.result && styles.has(familyStyleKey(item.sample))) item.result = 'conflict'
  }
}

// Older pages can flag duplicates early, but only the upload decides what gets saved.
watch([selection, library], async ([items, fonts], _, cleanup) => {
  if (!fonts.length || !items.some((item) => !item.result)) return
  matchLibraryStyles(items, fonts)
  const scan = new AbortController()
  lookup = scan
  cleanup(() => scan.abort())
  let pageNumber = nextPage.value
  while (pageNumber && items.some((item) => !item.result)) {
    try {
      const { data, next } = await libraryPage(scan.signal, pageNumber)
      if (scan.signal.aborted) return
      matchLibraryStyles(items, data)
      pageNumber = next
    } catch {
      if (!scan.signal.aborted) message.value = 'failed'
      return
    }
  }
})

async function choose() {
  const files = Array.from(input.value?.files ?? [])
  if (!files.length || !input.value || busy.value) return
  input.value.value = ''
  closeButton.value?.focus()
  clearPreview()
  preparing.value = true
  const current = selection.value
  const items: SelectedFont[] = []
  const samples = new Map<string, Sample>()
  const styles = new Set<string>()
  for (const file of files) {
    const item: SelectedFont = { file, notices: '', confirmed: false }
    try {
      // flow-allow frontend.md: repeat Vine's size limit to bound preview memory before any upload.
      if (file.size > MAX_FONT_BYTES) throw new Error()
      const bytes = await file.arrayBuffer()
      const digest = await sha256Hex(new Uint8Array(bytes))
      const previous = samples.get(digest)
      const sample = previous ?? (await loadSample(bytes))
      // Check browser support before confirmation, but don't retain decoded faces off screen.
      if (!previous) await new FontFace('preview-' + crypto.randomUUID(), bytes).load()
      item.sample = { ...sample, sha256: digest }
      const key = familyStyleKey(sample)
      if (previous) item.result = 'repeated'
      else if (styles.has(key)) item.result = 'conflict'
      samples.set(digest, sample)
      styles.add(key)
    } catch {
      item.result = 'invalid'
    }
    // Closing the dialog cancels local preparation. Losing connectivity only cancels requests.
    if (selection.value !== current) return
    items.push(item)
  }
  selection.value = items
  preparing.value = false
}

async function uploadFile(item: SelectedFont, userId: number, signal: AbortSignal) {
  const body = new FormData()
  body.set('file', item.file)
  body.set('notices', item.notices)
  body.set('packaging', 'yes')
  body.set('expectedUserId', String(userId))
  // flow-allow frontend.md: multipart writes share cancellation with the private library request.
  const response = await fetch(client.urlFor('my_fonts.store'), {
    method: 'POST',
    headers: buildJsonHeaders(),
    cache: 'no-store',
    signal,
    body,
  })
  if (response.status === 429) return 'throttled'
  if (response.status === 422) {
    const { errors } = (await response.json()) as { errors: { field: string }[] }
    const field = errors[0]?.field
    if (field === 'notices') return 'longNotices'
    if (field === 'packaging') return 'required'
    return field === 'file' ? 'invalid' : 'uploadFailed'
  }
  if (!response.ok && response.status !== 409) return 'uploadFailed'
  const {
    data: { result },
  } = (await response.json()) as Registry['my_fonts.store']['types']['response']
  return result === 'enrolled' ? 'created' : result
}

async function upload() {
  const userId = account.value
  if (!canSubmit.value || !userId) return
  lookup?.abort()
  closeButton.value?.focus()
  const signal = request.signal
  message.value = ''
  loading.value = true
  // Each file gets its own request and quota check, in the order selected.
  let throttled = false
  const batch = pending.value
  for (const item of batch) {
    try {
      item.result = throttled ? 'throttled' : await uploadFile(item, userId, signal)
      throttled = item.result === 'throttled'
    } catch {
      item.result = 'uploadFailed'
    }
    if (signal.aborted) break
  }
  // Refresh the picker once, including styles saved before a failure or cancellation.
  if (batch.some(({ result }) => result === 'created' || result === 'duplicate')) emit('changed')
  if (signal.aborted) return
  await loadLibrary(signal)
}
</script>

<template>
  <div class="manage">
    <button
      type="button"
      class="ed-btn-line"
      aria-haspopup="dialog"
      :title="copy('manage')"
      @click="openLibrary(false)"
    >
      {{ copy('title') }}
    </button>
    <button type="button" class="ed-btn-line" aria-haspopup="dialog" @click="openLibrary(true)">
      {{ copy('addFont') }}
    </button>
  </div>
  <Modal
    v-model:open="open"
    keep-text-open
    :title="copy('title')"
    content-class="my-fonts ed-light ph-no-capture ph-block"
    overlay-class="fonts-overlay"
  >
    <section class="library ed-scroll">
      <header>
        <h2>{{ copy('title') }}</h2>
        <button ref="closeButton" class="ed-btn-line" type="button" @click="open = false">
          {{ copy('close') }}
        </button>
      </header>
      <p v-if="!account || isOffline">{{ copy('access') }}</p>
      <template v-else>
        <p>{{ copy('limits') }}</p>
        <label class="picker ed-btn-line"
          >{{ copy('choose')
          }}<input
            ref="input"
            class="sr-only"
            type="file"
            multiple
            accept=".ttf,.otf"
            :disabled="busy"
            @change="choose"
        /></label>
        <p role="status">{{ busy ? copy('busy') : summary }}</p>
        <p v-if="message" role="alert">{{ copy(message) }}</p>
        <div v-if="preview" class="preview">
          <strong>{{ preview.family }} · {{ preview.style }}</strong>
          <p :style="{ fontFamily: preview.face.family }">{{ preview.text }}</p>
        </div>
        <form v-if="selection.length" @submit.prevent="upload">
          <p v-if="pending.length">{{ copy('privacy') }}</p>
          <fieldset v-for="[key, items] in families" :key="key">
            <legend v-if="items[0].sample && selection.length > 1">
              {{ items[0].sample.family }}
            </legend>
            <div
              v-for="(item, index) in items"
              :key="index"
              class="entry"
              role="group"
              :aria-label="item.file.name"
            >
              <div class="preview">
                <strong v-if="item.sample"
                  >{{ selection.length === 1 ? item.sample.family + ' · ' : ''
                  }}{{ item.sample.style }}</strong
                >
                <small>{{ item.file.name }}</small>
                <LocalFontSample v-if="item.sample" :file="item.file" :text="item.sample.text" />
              </div>
              <p
                v-if="item.result && item.result !== 'longNotices' && item.result !== 'required'"
                role="status"
              >
                {{ copy(item.result) }}
              </p>
              <button
                v-if="largerVersion(item)"
                class="ed-btn-line"
                type="button"
                :disabled="busy"
                @click="chooseSmallerVersion(item)"
              >
                {{ copy('useSmaller') }}
              </button>
              <template v-if="canUpload(item)">
                <label
                  >{{ copy('notices')
                  }}<textarea v-model="item.notices" rows="2" maxlength="64000" :disabled="busy" />
                </label>
                <p v-if="item.result === 'longNotices'" role="alert">{{ copy('longNotices') }}</p>
                <label class="permission"
                  ><input v-model="item.confirmed" type="checkbox" required :disabled="busy" />{{
                    copy('permission')
                  }}</label
                >
                <p v-if="item.result === 'required'" role="alert">{{ copy('required') }}</p>
              </template>
            </div>
          </fieldset>
          <button v-if="pending.length" type="submit" class="ed-btn-primary" :disabled="!canSubmit">
            {{ copy(pending.some((item) => item.result) ? 'retry' : 'add') }}
          </button>
        </form>
        <div v-if="selection.some((item) => item.result === 'family')" class="actions">
          <button type="button" class="ed-btn-line" :disabled="busy" @click="clearPreview">
            {{ copy('manage') }}
          </button>
          <LocalizedLink to="pro" target="_blank" rel="noopener">{{
            copy('upgrade')
          }}</LocalizedLink>
        </div>
        <p v-if="!selection.length && !library.length && !busy && !message">{{ copy('empty') }}</p>
        <button
          v-for="font in library"
          :key="font.id"
          type="button"
          class="ed-btn-line row"
          :disabled="busy"
          @click="previewFont(font)"
        >
          <span>{{ copy('preview') }}</span> {{ font.family }} · {{ font.style }}
        </button>
        <button
          v-if="nextPage"
          class="ed-btn-line"
          type="button"
          :disabled="busy"
          @click="loadLibrary(request.signal, nextPage)"
        >
          {{ copy('more') }}
        </button>
      </template>
    </section>
  </Modal>
</template>

<style scoped>
.manage {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
  margin-top: 6px;
}
:global(.fonts-overlay) {
  background: rgb(0 0 0 / 48%);
}
:global(.my-fonts) {
  width: min(440px, calc(100vw - 32px));
  border-radius: 8px;
  background: var(--mc-bg);
  color: var(--mc-ink);
  font: 14px/1.45 var(--mc-font-ui);
}
.library,
form,
.entry {
  display: grid;
  gap: 14px;
  min-width: 0;
  grid-template-columns: minmax(0, 1fr);
}
.library {
  max-height: calc(100dvh - 32px);
  overflow: auto;
  padding: 20px;
  overflow-wrap: anywhere;
}
fieldset {
  min-width: 0;
  margin: 0;
  padding: 0;
  border: none;
}
legend {
  font-size: 16px;
  font-weight: 600;
  padding: 0 0 8px;
  max-width: 100%;
}
.entry {
  gap: 8px;
}
.entry + .entry {
  margin-top: 16px;
}
header,
.actions,
.permission {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
h2,
p {
  margin: 0;
}
h2 {
  font-size: 21px;
}
textarea,
.preview {
  display: block;
  width: 100%;
  padding: 12px;
  border: 1px solid var(--mc-line);
  border-radius: 5px;
  background: var(--mc-surface);
}
.picker {
  position: relative;
  cursor: pointer;
}
.picker:focus-within {
  outline: 2px solid currentColor;
}
.preview small {
  display: block;
  color: var(--mc-muted);
}
textarea {
  display: block;
  margin-top: 6px;
  max-width: 100%;
  font: inherit;
}
.permission {
  align-items: flex-start;
}
.permission input {
  flex: none;
  width: 18px;
  height: 18px;
}
.preview p {
  font-size: 32px;
  line-height: 1.4;
}
.row {
  justify-content: flex-start;
  text-align: left;
}
.row span {
  color: var(--mc-muted);
}
[role='status']:empty {
  display: none;
}
</style>
