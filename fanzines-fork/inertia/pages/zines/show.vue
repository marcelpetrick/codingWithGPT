<script setup lang="ts">
import '~/css/editor.css'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Head, usePage } from '@inertiajs/vue3'
import { useRouter } from '@adonisjs/inertia/vue'
import type { Data } from '@generated/data'
import FanzinesLayout from '~/layouts/fanzines.vue'
import LocalizedLink from '~/components/localized_link.vue'
import ClientOnly from '~/components/ui/client_only.vue'
import Icon from '~/components/ui/icon.vue'
import Modal from '~/components/ui/modal.vue'
import FoldGuide from '~/components/zine/fold_guide.vue'
import ZineReaderPreview from '~/components/zine/zine_reader_preview.vue'
import ZineToggle from '~/components/zine/zine_toggle.vue'
import { useZineAnalytics } from '~/composables/use_zine_analytics'
import { useI18n } from '~/composables/use_i18n'
import { useZineToast } from '~/composables/use_zine_toast'
import type { ZineState } from '~/types/zine'
import { useLocalizedRoute } from '~/composables/use_localized_route'
import { useReaderDocument } from '~/composables/use_reader_document'
import { useReaderViewport } from '~/composables/use_reader_viewport'
import { transferRemix } from '~/utils/remix'
import { firstCoverImageUrl } from '~/utils/cloud_asset_urls'
import { exportZinePdf } from '~/utils/export_pdf'
import {
  exportErrorKey,
  exportZineToFanzineFile,
  packZineStateToBytes,
} from '~/utils/fanzine_browser'
import { buildZineFilename } from '~/utils/fanzine_format'

defineOptions({ layout: FanzinesLayout })

const props = defineProps<{
  publication: Data.ZinePublication.Variants['forReader']
  hideBranding: boolean
}>()

const { t, locale } = useI18n()
const { localizedVisit } = useLocalizedRoute()
const router = useRouter()
const page = usePage()
const { trackZineEvent } = useZineAnalytics('reader')
const toast = useZineToast()

function trackReaderEvent(
  event:
    | 'zine_reader_opened'
    | 'zine_reader_completed'
    | 'zine_reader_pdf_downloaded'
    | 'zine_reader_file_downloaded'
    | 'zine_reader_create_clicked'
    | 'zine_remix_started'
) {
  if (!props.publication.isPubliclyReadable || props.publication.canManage) return
  trackZineEvent(event, {
    zine_id: props.publication.zineId,
    remix_enabled: props.publication.allowDownloadFanzine,
    branded: !props.hideBranding,
    single_page: singlePage.value,
  })
}

const controlsHidden = ref(false)
const actions = ref<HTMLElement | null>(null)
const { isCompactLayout: singlePage } = useReaderViewport(() =>
  Object.values(hydrated.value.elements)
)
watch(singlePage, () => {
  controlsHidden.value = false
})

function closeOnAction(event: MouseEvent) {
  if (!singlePage.value || !(event.target instanceof Element)) return
  if (!event.target.closest('button, a')) return
  actions.value?.hidePopover()
}

const isExportingPdf = ref(false)
const isExportingFanzine = ref(false)
const isRemixing = ref(false)
const isFoldGuideOpen = ref(false)
const isPrintModalOpen = ref(false)
const printExportGuides = ref(true)
const printExportSafeMargins = ref(true)

const displayTitle = computed(() => props.publication.title.trim() || t('zines.untitled'))
const byline = computed(() =>
  props.publication.authorName ? t('reader.byAuthor', { author: props.publication.authorName }) : ''
)
const titleGroup = ref<HTMLElement | null>(null)
const showDetails = ref(false)

watch(
  [singlePage, displayTitle, byline],
  (_, __, onCleanup) => {
    if (!singlePage.value || !titleGroup.value) return

    const lines = Array.from(titleGroup.value.children)
    // scrollWidth and clientWidth round away fractional overflow near the ellipsis.
    const text = document.createRange()
    const measure = () => {
      showDetails.value = lines.some((line) => {
        const width = line.getBoundingClientRect().width
        text.selectNodeContents(line)
        return !width || text.getBoundingClientRect().width > width
      })
    }

    const observer = new ResizeObserver(measure)
    for (const line of lines) observer.observe(line)
    // A font swap can change the text width without resizing its container.
    document.fonts.addEventListener('loadingdone', measure)
    measure()
    onCleanup(() => {
      observer.disconnect()
      document.fonts.removeEventListener('loadingdone', measure)
    })
  },
  { flush: 'post' }
)

const seoTitle = computed(() =>
  props.hideBranding ? displayTitle.value : `${displayTitle.value} | Fanzines`
)
const seoDescription = computed(
  () =>
    props.publication.description?.trim() ||
    (props.hideBranding
      ? displayTitle.value
      : t('reader.seo.defaultDescription', { title: displayTitle.value }))
)
const robotsContent = computed(() =>
  props.publication.isIndexable ? 'index, follow' : 'noindex, nofollow'
)

const { hydrated, elementsByPage, pageStyles } = useReaderDocument(() => props.publication)
const coverImage = computed(() => firstCoverImageUrl(props.publication))

watch(
  () => props.publication.publicId,
  () => {
    printExportGuides.value = hydrated.value.exportGuides
    printExportSafeMargins.value = hydrated.value.exportSafeMargins !== false
  },
  { immediate: true }
)

function buildExportState(
  overrides?: Partial<Pick<ZineState, 'exportGuides' | 'exportSafeMargins'>>
): ZineState {
  return {
    selectedPageId: 'front-cover',
    selectedElementId: null,
    elements: hydrated.value.elements,
    pageElementIds: hydrated.value.pageElementIds,
    pageStyles: hydrated.value.pageStyles,
    previewGuides: false,
    exportGuides: overrides?.exportGuides ?? hydrated.value.exportGuides,
    exportSafeMargins: overrides?.exportSafeMargins ?? hydrated.value.exportSafeMargins,
    documentMeta: hydrated.value.documentMeta,
  }
}

async function handlePrintPdf() {
  if (isExportingPdf.value) return
  isExportingPdf.value = true
  try {
    await exportZinePdf(
      buildExportState({
        exportGuides: printExportGuides.value,
        exportSafeMargins: printExportSafeMargins.value,
      }),
      {
        filename: buildZineFilename(displayTitle.value, '.pdf'),
      }
    )
    trackReaderEvent('zine_reader_pdf_downloaded')
    isPrintModalOpen.value = false
    toast.add({ title: t('reader.pdfReady') })
  } catch {
    toast.add({ color: 'error', title: t('reader.pdfFailed') })
  } finally {
    isExportingPdf.value = false
  }
}

async function handleDownloadFanzine() {
  if (isExportingFanzine.value || !props.publication.allowDownloadFanzine) return
  isExportingFanzine.value = true
  try {
    const file = await exportZineToFanzineFile(buildExportState(), {
      locale: props.publication.locale ?? locale.value,
    })
    trackReaderEvent('zine_reader_file_downloaded')
    toast.add({
      title: t('editor.file.exportSuccess'),
      description: t('editor.file.exportSuccessDescription', { filename: file.filename }),
    })
  } catch (error) {
    toast.add({
      color: 'error',
      title: t('editor.file.errors.exportTitle'),
      description: t(exportErrorKey(error)),
    })
  } finally {
    isExportingFanzine.value = false
  }
}

let disposed = false
let preparing: AbortController | undefined
let remixNotice: number | undefined
onBeforeUnmount(() => {
  disposed = true
  preparing?.abort()
  if (remixNotice) toast.remove(remixNotice)
})

function remixNavigationFailed() {
  if (disposed) return false
  remixNotice = toast.add({
    color: 'error',
    title: t('reader.remixUnavailable'),
    actions: [{ label: t('reader.actions.downloadFanzine'), onClick: handleDownloadFanzine }],
    duration: 0,
  }).id
  return false
}

async function handleRemix() {
  if (isRemixing.value || !props.publication.allowDownloadFanzine) return
  if (remixNotice) toast.remove(remixNotice)
  isRemixing.value = true
  const userId = page.props.user?.id
  trackReaderEvent('zine_remix_started')
  const controller = new AbortController()
  preparing = controller
  const { signal } = controller
  // A later navigation wins even if its response is slower than the image reads.
  const cancel = () => {
    controller.abort()
    isRemixing.value = false
  }
  document.addEventListener(
    'inertia:start',
    (event) => {
      if (!event.detail.visit.prefetch) cancel()
    },
    { signal }
  )
  window.addEventListener('pagehide', cancel, { signal })
  let bytes: Uint8Array<ArrayBuffer>
  try {
    // Resolve the lazy editor before handing it the archive. If its script
    // is unavailable the reader can still offer the permitted download.
    const editor = await import('~/components/zine/zine_editor.vue').catch(() => null)
    if (signal.aborted) return
    if (!editor) {
      isRemixing.value = false
      return remixNavigationFailed()
    }
    const packed = await packZineStateToBytes(buildExportState(), {
      locale: props.publication.locale ?? locale.value,
      signal,
    })
    if (signal.aborted) return
    bytes = packed.bytes
  } catch (error) {
    if (signal.aborted) return
    isRemixing.value = false
    toast.add({
      color: 'error',
      title: t('reader.remixFailed'),
      description: t(exportErrorKey(error)),
    })
    return
  } finally {
    controller.abort()
    if (preparing === controller) preparing = undefined
  }

  let discardTransfer: (() => void) | undefined
  router.visit(localizedVisit('editor', { source: 'remix' }), {
    onBeforeUpdate(destination) {
      if (disposed || destination.component !== 'editor' || destination.props.user?.id !== userId)
        return
      discardTransfer = transferRemix(destination.props, {
        bytes,
        intent: props.publication.canManage ? 'owner_remix' : 'remix',
      })
    },
    onNetworkError: remixNavigationFailed,
    onHttpException: remixNavigationFailed,
    onFinish() {
      // A successful visit unmounts the reader before the lazy editor takes the copy.
      if (!disposed) discardTransfer?.()
      isRemixing.value = false
    },
  })
}

onMounted(() => {
  trackReaderEvent('zine_reader_opened')
})
</script>

<template>
  <Head :title="displayTitle">
    <link v-if="coverImage" rel="preload" as="image" crossorigin="anonymous" :href="coverImage" />
    <meta name="description" :content="seoDescription" />
    <meta name="robots" :content="robotsContent" />
    <meta property="og:title" :content="seoTitle" />
    <meta property="og:description" :content="seoDescription" />
    <meta property="og:type" content="article" />
    <meta v-if="!hideBranding" property="og:site_name" content="Fanzines" />
    <meta property="og:url" :content="publication.shareUrl" />
    <meta property="og:image" :content="publication.ogImageUrl" />
    <meta property="og:image:type" content="image/png" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" :content="seoTitle" />
    <meta name="twitter:description" :content="seoDescription" />
    <meta name="twitter:image" :content="publication.ogImageUrl" />
  </Head>

  <div
    class="pub-reader-shell"
    :class="{ 'is-phone': singlePage, 'is-reading': controlsHidden }"
    data-testid="published-zine-reader"
  >
    <header class="pub-header">
      <div class="pub-header-left">
        <template v-if="!hideBranding">
          <LocalizedLink to="home" class="pub-brand" data-testid="reader-header-brand">
            fanzines.app
          </LocalizedLink>
          <span class="pub-divider" aria-hidden="true">/</span>
        </template>
        <div ref="titleGroup" class="pub-title-group">
          <h1 class="pub-title" :title="displayTitle">{{ displayTitle }}</h1>
          <p v-if="byline" class="pub-author">{{ byline }}</p>
        </div>
      </div>

      <button
        v-if="singlePage"
        type="button"
        class="pub-btn-outline pub-more"
        popovertarget="reader-actions"
        :aria-label="t('reader.actions.menu')"
        :title="t('reader.actions.menu')"
      >
        <Icon name="i-lucide-more-vertical" aria-hidden="true" />
      </button>

      <div
        id="reader-actions"
        ref="actions"
        class="pub-actions"
        :popover="singlePage ? 'auto' : undefined"
        :role="singlePage ? 'group' : undefined"
        :tabindex="singlePage ? 0 : undefined"
        :aria-label="singlePage ? t('reader.actions.menu') : undefined"
        @click="closeOnAction"
      >
        <div v-if="singlePage && showDetails" class="pub-details">
          <strong>{{ displayTitle }}</strong>
          <p v-if="byline" class="pub-author">{{ byline }}</p>
        </div>
        <button
          type="button"
          class="pub-btn-outline"
          data-testid="reader-fold-guide-btn"
          @click="isFoldGuideOpen = true"
        >
          <Icon name="i-lucide-scissors" aria-hidden="true" />
          <span class="pub-btn-label">{{ t('reader.actions.foldGuide') }}</span>
        </button>

        <button
          v-if="publication.allowDownloadFanzine"
          type="button"
          class="pub-btn-outline"
          :disabled="isExportingFanzine"
          data-testid="reader-download-fanzine-btn"
          @click="handleDownloadFanzine"
        >
          <Icon name="i-lucide-file-down" aria-hidden="true" />
          <span class="pub-btn-label">{{ t('reader.actions.downloadFanzine') }}</span>
        </button>

        <button
          v-if="publication.allowDownloadFanzine"
          type="button"
          class="pub-btn-outline"
          :disabled="isRemixing"
          data-testid="reader-remix-btn"
          @click="handleRemix"
        >
          <Icon name="i-lucide-sparkles" aria-hidden="true" />
          <span class="pub-btn-label">{{ t('reader.actions.remix') }}</span>
        </button>

        <button
          type="button"
          class="pub-btn-primary"
          :disabled="isExportingPdf"
          data-testid="reader-print-pdf-btn"
          @click="isPrintModalOpen = true"
        >
          <Icon
            :name="isExportingPdf ? 'i-lucide-loader-circle' : 'i-lucide-printer'"
            :class="{ 'ed-spinning': isExportingPdf }"
            aria-hidden="true"
          />
          <span>{{
            isExportingPdf ? t('reader.actions.exportingPdf') : t('reader.actions.printPdf')
          }}</span>
        </button>

        <LocalizedLink
          v-if="publication.canManage"
          to="zineEdit"
          :zine-id="publication.zineId"
          class="pub-btn-outline"
        >
          <Icon name="i-lucide-pencil" aria-hidden="true" />
          <span class="pub-btn-label">{{ t('reader.actions.edit') }}</span>
        </LocalizedLink>
        <p v-if="singlePage" class="pub-hint">{{ t('reader.gestureHint') }}</p>
      </div>
      <button
        v-if="singlePage"
        type="button"
        class="pub-btn-outline pub-focus"
        :aria-label="controlsHidden ? t('reader.showControls') : t('reader.hideControls')"
        @click="controlsHidden = !controlsHidden"
      >
        <Icon :name="controlsHidden ? 'i-lucide-eye' : 'i-lucide-expand'" aria-hidden="true" />
      </button>
    </header>

    <div v-if="!publication.isPubliclyReadable" class="pub-preview-banner" role="status">
      {{
        publication.isTakenDown
          ? t('reader.banner.takenDownOwner')
          : t('reader.banner.unpublishedOwner')
      }}
    </div>

    <main class="pub-stage">
      <ClientOnly>
        <ZineReaderPreview
          readonly
          :single-page="singlePage"
          :controls-hidden="controlsHidden"
          :elements-by-page="elementsByPage"
          :page-styles="pageStyles"
          @completed.once="trackReaderEvent('zine_reader_completed')"
        />
        <template #fallback>
          <div class="pub-fallback">
            <img
              v-if="publication.coverUrl"
              :src="publication.signedCoverUrl ?? publication.coverUrl"
              :alt="displayTitle"
              class="pub-fallback-cover"
            />
            <p>{{ t('reader.loading') }}</p>
          </div>
        </template>
      </ClientOnly>
    </main>

    <footer v-show="!controlsHidden" class="pub-footer">
      <LocalizedLink
        v-if="!hideBranding"
        to="editor"
        :qs="publication.canManage ? undefined : { source: 'reader' }"
        class="pub-attribution"
        data-testid="reader-branding-badge"
        @click="trackReaderEvent('zine_reader_create_clicked')"
      >
        <span>{{ t('reader.madeWith') }}</span>
        <strong>fanzines.app</strong>
      </LocalizedLink>
      <a
        :href="`mailto:abuse@fanzines.app?subject=${encodeURIComponent(`Report fanzine ${publication.publicId}`)}`"
        class="pub-report-link"
      >
        {{ t('reader.report') }}
      </a>
    </footer>

    <Modal
      v-model:open="isPrintModalOpen"
      :title="t('editor.review.options')"
      overlay-class="pub-modal-overlay"
      content-class="pub-print-modal-card ed-light"
    >
      <div class="pub-print-modal" data-testid="reader-print-modal">
        <div class="pub-modal-head">
          <h3>{{ t('editor.review.options') }}</h3>
          <button
            type="button"
            class="pub-modal-close"
            :aria-label="t('editor.ready.close')"
            @click="isPrintModalOpen = false"
          >
            <Icon name="i-lucide-x" aria-hidden="true" />
          </button>
        </div>

        <div class="pub-print-options">
          <div class="pub-print-option">
            <ZineToggle v-model="printExportGuides">
              {{ t('editor.review.guides') }}
            </ZineToggle>
            <p>{{ t('editor.review.guidesHelp') }}</p>
          </div>
          <div class="pub-print-option">
            <ZineToggle v-model="printExportSafeMargins">
              {{ t('editor.review.safeMargin') }}
            </ZineToggle>
            <p>{{ t('editor.review.safeMarginHelp') }}</p>
          </div>
        </div>

        <button
          type="button"
          class="ed-btn-primary pub-print-submit"
          :disabled="isExportingPdf"
          data-testid="reader-confirm-print-pdf-btn"
          @click="handlePrintPdf"
        >
          <span>{{
            isExportingPdf ? t('reader.actions.exportingPdf') : t('editor.topbar.download')
          }}</span>
          <Icon
            :name="isExportingPdf ? 'i-lucide-loader-circle' : 'i-lucide-download'"
            :class="{ 'ed-spinning': isExportingPdf }"
            aria-hidden="true"
          />
        </button>
      </div>
    </Modal>

    <Modal
      v-model:open="isFoldGuideOpen"
      :title="t('reader.actions.foldGuide')"
      overlay-class="pub-modal-overlay"
      content-class="pub-modal-card ed-light"
    >
      <div class="pub-modal-head">
        <h3>{{ t('reader.actions.foldGuide') }}</h3>
        <button
          type="button"
          class="pub-modal-close"
          :aria-label="t('editor.ready.close')"
          @click="isFoldGuideOpen = false"
        >
          <Icon name="i-lucide-x" aria-hidden="true" />
        </button>
      </div>
      <FoldGuide />
    </Modal>
  </div>
</template>

<style scoped>
.pub-reader-shell {
  display: flex;
  height: 100dvh;
  flex-direction: column;
  overflow: hidden;
  background-color: var(--mc-mat);
  background-image:
    linear-gradient(to right, rgb(255 255 255 / 4%) 1px, transparent 1px),
    linear-gradient(to bottom, rgb(255 255 255 / 4%) 1px, transparent 1px);
  background-size: 48px 48px;
  color: var(--mc-mat-text);
  font-family: var(--mc-font-ui);
}

.pub-reader-shell :deep(.ed-segment) {
  border-color: var(--mc-mat-line);
  background: rgb(19 43 37 / 44%);
}

.pub-reader-shell :deep(.ed-segment-item) {
  color: var(--mc-mat-muted);
}

.pub-reader-shell :deep(.ed-segment-item:hover:not(:disabled):not(.is-active)) {
  color: var(--mc-mat-text);
}

.pub-reader-shell :deep(.ed-segment-item.is-active) {
  background: var(--mc-bg);
  color: var(--mc-ink);
  box-shadow: 0 1px 2px rgb(7 18 15 / 24%);
}

.pub-header {
  display: flex;
  flex: none;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px 20px;
  min-height: 60px;
  padding: 10px 24px;
  border-bottom: 1px solid rgb(255 255 255 / 12%);
  background: rgb(19 43 37 / 86%);
  backdrop-filter: blur(8px);
}

.pub-header-left {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 10px;
}

.pub-brand {
  flex: none;
  color: var(--mc-mat-text);
  font-family: var(--mc-font-display);
  font-size: 17px;
  font-weight: 700;
  letter-spacing: -0.02em;
}

.pub-divider {
  color: var(--mc-mat-line);
}

.pub-title-group {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 1px;
}

.pub-title {
  margin: 0;
  font-family: var(--mc-font-display);
  font-size: 16px;
  font-weight: 700;
  color: #ffffff;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pub-author {
  margin: 0;
  color: var(--mc-mat-muted);
  font-size: 12px;
}

.pub-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.pub-btn-outline,
.pub-btn-primary {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 8px 13px;
  border-radius: 4px;
  font-size: 13px;
  font-weight: 600;
  line-height: 1.2;
  cursor: pointer;
  transition:
    background 150ms ease,
    border-color 150ms ease;
}

.pub-btn-outline {
  border: 1px solid var(--mc-mat-line);
  background: rgb(19 43 37 / 40%);
  color: var(--mc-mat-text);
}

.pub-btn-outline:hover:not(:disabled) {
  border-color: var(--mc-mat-text);
  background: rgb(234 241 237 / 10%);
}

.pub-btn-primary {
  border: 1px solid var(--mc-accent);
  background: var(--mc-accent);
  color: var(--mc-ink);
}

.pub-btn-primary:hover:not(:disabled) {
  background: var(--mc-accent-on-mat);
  border-color: var(--mc-accent-on-mat);
}

.pub-btn-primary:focus-visible {
  outline: 2px solid var(--mc-mat-text);
  outline-offset: 2px;
}

.pub-btn-outline .iconify,
.pub-btn-primary .iconify {
  width: 15px;
  height: 15px;
}

.pub-preview-banner {
  padding: 8px 20px;
  background: #fff2e8;
  color: #7a2e0e;
  text-align: center;
  font-size: 13px;
  font-weight: 600;
}

.pub-stage {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
  padding: 20px 16px 12px;
}

.pub-fallback {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 16px;
  margin: auto;
  color: var(--mc-mat-muted);
}

.pub-fallback-cover {
  max-width: 280px;
  border-radius: 2px;
  box-shadow: 0 20px 48px rgb(7 18 15 / 44%);
}

.pub-footer {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 24px;
  border-top: 1px solid rgb(255 255 255 / 10%);
  background: rgb(19 43 37 / 72%);
  font-size: 12.5px;
  color: var(--mc-mat-muted);
}

.pub-attribution {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.pub-attribution strong {
  color: var(--mc-mat-text);
  font-family: var(--mc-font-display);
}

.pub-report-link {
  margin-left: auto;
  color: var(--mc-mat-muted);
  text-decoration: underline;
  text-underline-offset: 3px;
}

.pub-report-link:hover {
  color: var(--mc-mat-text);
}

.pub-modal-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 14px;
}

.pub-modal-head h3 {
  margin: 0;
  font-family: var(--mc-font-display);
  font-size: 18px;
}

.pub-modal-close {
  display: grid;
  width: 30px;
  height: 30px;
  place-items: center;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: var(--mc-ink);
}

.pub-modal-close:hover {
  background: var(--mc-surface);
}

.pub-print-modal {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.pub-print-modal .pub-modal-head {
  margin-bottom: 0;
}

.pub-print-options {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.pub-print-option {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.pub-print-option p {
  margin: 0;
  color: var(--mc-muted);
  font-size: 12.5px;
  line-height: 1.4;
}

.pub-print-submit {
  width: 100%;
  min-height: 44px;
  height: auto;
  padding: 10px 16px;
  border-radius: 6px;
  font-size: 14px;
  line-height: 1.25;
}

/* The server renders before syncLayout can switch to the phone controls. */
@media (max-width: 700px), (max-width: 960px) and (max-height: 520px) {
  .pub-brand,
  .pub-divider,
  .pub-actions:not([popover]) {
    display: none;
  }
}

.is-phone .pub-header {
  min-height: 0;
  flex-wrap: nowrap;
  gap: 8px;
  padding: 2px 8px;
}

.is-phone .pub-header-left {
  flex: 1;
}

.is-phone .pub-header-left .pub-author {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.is-phone .pub-btn-primary,
.is-phone .pub-btn-outline {
  justify-content: center;
  min-height: 44px;
  padding: 8px 10px;
}

.is-phone .pub-more,
.is-phone .pub-focus {
  flex: none;
  width: 44px;
}

.is-phone .pub-actions {
  position: fixed;
  inset: 48px 8px auto auto;
  width: min(280px, 100% - 16px);
  max-height: calc(100dvh - 56px);
  overflow-y: auto;
  margin: 0;
  padding: 8px;
  border: 1px solid var(--mc-mat-line);
  border-radius: 6px;
  background: var(--mc-mat);
  color: var(--mc-mat-text);
  box-shadow: 0 12px 28px rgb(7 18 15 / 40%);
  flex-direction: column;
  align-items: stretch;
  flex-wrap: nowrap;
}

.pub-details,
.pub-hint {
  padding: 4px;
  overflow-wrap: anywhere;
}

.pub-details strong {
  font-family: var(--mc-font-display);
}

.pub-hint {
  font-size: 12px;
  line-height: 1.4;
  color: var(--mc-mat-muted);
  text-align: center;
  text-wrap: balance;
}

.is-phone .pub-actions:not(:popover-open) {
  display: none;
}

.is-phone .pub-stage {
  padding: 0;
}

.is-phone .pub-footer {
  padding: 0 12px env(safe-area-inset-bottom);
}

.is-phone .pub-footer a {
  display: inline-flex;
  min-height: 28px;
  align-items: center;
}

.is-reading .pub-header {
  position: absolute;
  top: 0;
  right: 0;
  z-index: 5;
  border: 0;
  background: transparent;
  backdrop-filter: none;
}

.is-reading .pub-header > :not(.pub-focus) {
  display: none;
}

.is-reading .pub-focus {
  background: var(--mc-mat);
}

@media (min-width: 961px) and (max-height: 520px) {
  .pub-reader-shell {
    height: auto;
    min-height: 100dvh;
    overflow: visible;
  }

  .pub-stage {
    min-height: 360px;
  }
}
</style>

<style>
.pub-modal-overlay {
  background: rgb(11 10 9 / 64%);
}

.pub-modal-card,
.pub-print-modal-card {
  max-height: calc(100dvh - 32px);
  overflow-y: auto;
  padding: 20px;
  border-radius: 8px;
  background: var(--mc-bg);
  color: var(--mc-ink);
  font-family: var(--mc-font-ui);
}

.pub-modal-card {
  width: min(560px, 100%);
}

.pub-print-modal-card {
  width: min(380px, 100%);
}
</style>
