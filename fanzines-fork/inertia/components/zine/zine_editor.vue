<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  provide,
  ref,
  shallowRef,
  useId,
  watch,
} from 'vue'
import { usePage } from '@inertiajs/vue3'
import { useRouter } from '@adonisjs/inertia/vue'
import type { Data } from '@generated/data'
import { useBrowserDraftDeadline } from '~/composables/use_browser_draft_deadline'
import { useI18n } from '~/composables/use_i18n'
import { useLocalizedRoute } from '~/composables/use_localized_route'
import { useLocalizedImage } from '~/composables/use_localized_image'
import { isFileDrag } from '~/utils/drag'
import { isFanzineFile } from '~/utils/fanzine_format'
import LocaleSwitch from '~/components/locale_switch.vue'
import LocalizedLink from '~/components/localized_link.vue'
import CreatorSurvey from '~/components/zine/creator_survey.vue'
import { useCreatorSurveys } from '~/composables/use_creator_surveys'
import BrowserDraftRecovery from '~/components/zine/browser_draft_recovery.vue'
import { ensureZineFontsLoaded } from '~/utils/zine_fonts'
import CloudSaveStatus from '~/components/zine/cloud_save_status.vue'
import DropOverlay from '~/components/zine/drop_overlay.vue'
import EditorBrand from '~/components/zine/editor_brand.vue'
import ElementInspector from '~/components/zine/element_inspector.vue'
import ExportError from '~/components/zine/export_error.vue'
import FlowSteps from '~/components/zine/flow_steps.vue'
import MobileBar from '~/components/zine/mobile_bar.vue'
import MobileDesignMenu from '~/components/zine/mobile_design_menu.vue'
import PageCanvas from '~/components/zine/page_canvas.vue'
import PageStrip from '~/components/zine/page_strip.vue'
import PagesSidebar from '~/components/zine/pages_sidebar.vue'
import PdfReadyDialog from '~/components/zine/pdf_ready_dialog.vue'
import ReviewFormats from '~/components/zine/review_formats.vue'
import ReviewPanel from '~/components/zine/review_panel.vue'
import ShareZineModal from '~/components/zine/share_zine_modal.vue'
import SheetPreview from '~/components/zine/sheet_preview.vue'
import ReplaceConfirmModal from '~/components/zine/replace_confirm_modal.vue'
import TemplatesModal from '~/components/zine/templates_modal.vue'
import ZineReaderPreview from '~/components/zine/zine_reader_preview.vue'
import ZineSocialPreview from '~/components/zine/zine_social_preview.vue'
import ZineToggle from '~/components/zine/zine_toggle.vue'
import AddShapeMenu from '~/components/zine/add_shape_menu.vue'
import DropdownMenu, { type DropdownItem } from '~/components/ui/dropdown_menu.vue'
import Icon from '~/components/ui/icon.vue'
import Drawer from '~/components/ui/drawer.vue'
import Modal from '~/components/ui/modal.vue'
import { useCloudNavigation } from '~/composables/use_cloud_navigation'
import {
  useCloudZine,
  type CloudReplacement,
  type ReplacementError,
} from '~/composables/use_cloud_zine'
import { PAGE_IDS, isFillableShapeElement, type ShapeKind, type ZineSnapshot } from '~/types/zine'
import { privateTabLocked, privateEditor } from '~/utils/draft_session'
import { getSocialSlideSize } from '~/utils/export_social'
import { PANEL_SIZE_LABEL, READING_SPREADS } from '~/utils/zine_layout'
import { useDesignHistory } from '~/composables/use_design_history'
import { useZineToast } from '~/composables/use_zine_toast'
import {
  editorDraftKey,
  retainSnapshotObjectUrls,
  useZineStore,
} from '~/composables/use_zine_store'
import { useZineAnalytics, useEditorMilestones } from '~/composables/use_zine_analytics'
import { useZineImageImport, type ImageInputMethod } from '~/composables/use_zine_image_import'
import { useZineDragState } from '~/composables/use_zine_drag_state'
import { useZineEditorView, type InspectorTab } from '~/composables/use_zine_editor_view'
import { useZineElementActions } from '~/composables/use_zine_element_actions'
import {
  useZineExport,
  type ExportInputMethod,
  type PdfExportFormat,
} from '~/composables/use_zine_export'
import { useTrackedZinePageSelection } from '~/composables/use_tracked_zine_page_selection'
import { useZinePageLabels } from '~/composables/use_zine_page_labels'
import { usePageLayouts } from '~/composables/use_page_layouts'
import { subscribePwaLaunchFiles, usePwa, prepareOfflineEditor } from '~/composables/use_pwa'
import {
  registerBeforeFanzineExport,
  useFanzineFile,
  type FanzineImportInputMethod,
  type PreparedFanzineFile,
} from '~/composables/use_fanzine_file'
import OfflineEditorStatus from '~/components/zine/offline_editor_status.vue'
import {
  resolveStarterTemplateId,
  useZineTemplates,
  type StarterTemplateId,
  type TemplateInputMethod,
} from '~/composables/use_zine_templates'

type AddInputMethod = 'canvas_dock' | 'mobile_bar'

const props = defineProps<{
  offlineStart?: boolean
  initialZine?: Data.Zine.Variants['forEditor']
}>()

const emit = defineEmits<{ detach: [] }>()
const page = usePage()
const router = useRouter()
const currentUser = computed(() => page.props.user)

const {
  state,
  documentGeneration,
  hasContent,
  hasDraft,
  hasProject,
  hasPendingImages,
  hasPendingFont,
  currentPageElements,
  elementCount,
  selectedElement,
  addTextElement,
  addShapeElement,
  selectElement,
  captureSnapshot,
  restoreProject,
  resetZine,
  resetSession,
} = useZineStore()

const { t } = useI18n()
const browserDraftDeadline = useBrowserDraftDeadline()
const { localizedVisit, localizedZineEditVisit } = useLocalizedRoute()
const {
  cloudZineId,
  cloudPublication,
  isCloudDraft,
  hasUnpublishedChanges,
  saveStatus,
  failedSave,
  conflictInfo,
  isSaving,
  isReplacing,
  replaceFromFile,
  isStartingHandoff,
  failedPreparation,
  hasPendingHandoff,
  hydrateCloudZine,
  prepareCloudImport,
  detachCloudDraft,
  resetCloudContext,
  setTitle,
  startCloudPreview,
  captureFirstSave,
  workInFileOnly,
  isCloudPreview,
  markDirtyAndScheduleAutosave,
  connectionChanged,
  saveToCloud,
  prepareGuestSignInHandoff,
  consumePendingHandoff,
  discardPendingHandoff,
} = useCloudZine()
const toast = useZineToast()
const isBlankExportOpen = ref(false)
const confirmPrivateSave = ref(false)
const isShareModalOpen = ref(false)
let shareAfterSave = false
const isConflictModalOpen = ref(false)
watch(conflictInfo, (conflict) => {
  isConflictModalOpen.value = Boolean(conflict)
})
const zineTitle = computed({
  get: () => state.value.documentMeta?.title ?? '',
  set: (value: string) => setTitle(value),
})
const localizedImage = useLocalizedImage()
const { canInstall, promptInstall, isOffline, updateBlocked } = usePwa()
const { pageLabel, pagePlace } = useZinePageLabels()
const { trackZineEvent } = useZineAnalytics()
const { processImageFiles } = useZineImageImport()
const { isDragActive, isShapeImageDrag, markDragEnter, markDragLeave, resetDrag } =
  useZineDragState()
const { removeSelected } = useZineElementActions()
const {
  isExporting,
  lastExportFormat,
  exportError,
  exportContext,
  resetExportFeedback,
  exportPdf,
} = useZineExport()
const { selectTrackedPage } = useTrackedZinePageSelection()
const { forgetLayouts } = usePageLayouts()
const { templateName, applyTemplate } = useZineTemplates()
type IncomingProject =
  | { kind: 'template'; id: StarterTemplateId; inputMethod: TemplateInputMethod }
  | { kind: 'file'; file: PreparedFanzineFile; importCopy?: ReturnType<typeof prepareCloudImport> }
const pendingProject = shallowRef<IncomingProject>()
const importingCopy = shallowRef<AbortController>()
const importError = ref('')
const replacement = shallowRef<CloudReplacement>()
const replacementInput = ref<HTMLInputElement>()
const replacementError = ref<ReplacementError>()
watch([isOffline, privateTabLocked], ([offline, locked]) => {
  // Only the replacement knows which document to compare after a lost response.
  if (!offline && !locked && replacement.value?.submitted) return
  void connectionChanged(offline || locked)
})
const rejected = computed(() =>
  Boolean(replacementError.value && replacementError.value !== 'unknown')
)
const replacementAction = computed(() => {
  if (rejected.value) return t('editor.file.confirmOpen')
  if (isOffline.value) return t('app.pwa.offlineTitle')
  return t(
    replacementError.value ? 'editor.file.replacement.check' : 'editor.file.replacement.confirm'
  )
})
const replacementMessage = computed(() => {
  const filename = replacement.value?.filename ?? ''
  const error = replacementError.value
  if (!error) {
    const body = t('editor.file.replacement.body', { filename })
    const warnings = replacement.value?.file.warnings
    if (!warnings?.length) return body
    const font = warnings.some((warning) => warning.code === 'UNKNOWN_FONT')
    return `${body} ${t(font ? 'editor.file.warnings.unknownFont' : 'editor.file.warnings.generic')}`
  }
  if (error === 'unknown') return t('editor.file.replacement.unknown')
  if (error === 'image' && replacement.value?.file.cloudImportError) {
    return replacement.value.file.cloudImportError
  }
  const reason =
    error === 'quota' ? t('zines.recovery.imageLimit') : t(`editor.file.replacement.${error}`)
  return `${reason} ${t('editor.file.replacement.separate', { filename })}`
})
const {
  isExportingFile,
  isImportingFile,
  exportFanzine,
  prepareFanzineFile,
  openPreparedFile,
  discardPreparedFile,
} = useFanzineFile()
const {
  mode,
  inspectorTab,
  showFolded,
  exportMode,
  digitalLayout,
  socialAspect,
  socialBackdrop,
  socialSlideIndex,
  prefersSpread,
  isTemplatesModalOpen,
  isPdfReadyOpen,
  isEditingText,
  pageIndex,
  previousPageId,
  nextPageId,
  facingPageId,
  canShowSpread,
  showsSpread,
  filledPageIds,
  resetView,
} = useZineEditorView()

const fileInput = ref<HTMLInputElement | null>(null)
const fanzineFileInput = ref<HTMLInputElement | null>(null)
const importFileInput = ref<HTMLInputElement | null>(null)
const pageCanvasRef = ref<InstanceType<typeof PageCanvas> | null>(null)
const tabOnly = computed(() => !isCloudDraft.value && !hasPendingHandoff.value)
const ready = ref(false)
const confirmNew = ref(false)
const downloadRevision = ref<number>()
const revision = ref(0)
const downloadState = computed(() => {
  if (downloadRevision.value === undefined || !hasUnsavedChanges.value) return
  if (hasPendingImages.value || hasPendingFont.value) return 'outdated'
  return downloadRevision.value === revision.value ? 'current' : 'outdated'
})
let disposed = false
const fontLoadFailed = ref(false)

function reloadEditor() {
  window.location.reload()
}
let remixNotice: number | undefined

// This choice belongs to the editor session. Clearing the last element should
// leave a clean sheet, just like choosing to start blank.
const introDismissed = ref(Boolean(props.initialZine))
const showIntro = computed(
  () =>
    !introDismissed.value &&
    !state.value.documentMeta?.createdAt &&
    state.value.selectedPageId === 'front-cover'
)
const showTemplatePromo = computed(() => !showIntro.value && !hasDraft.value)

watch(hasDraft, (started) => {
  if (!started) return
  introDismissed.value = true
  surveys.started()
})

const mobileToolsOpen = ref(false)
const inspectorId = useId()
const isDesktopLayout = ref(
  typeof window !== 'undefined' ? window.matchMedia('(min-width: 1024px)').matches : false
)
const isRenaming = ref(false)
const renameDraft = ref('')
const pendingTitle = computed(() =>
  isRenaming.value && renameDraft.value !== zineTitle.value ? renameDraft.value : undefined
)
watch(pendingTitle, () => revision.value++)
provide(
  editorDraftKey,
  computed(() => ({
    revision: revision.value,
    title: pendingTitle.value,
    text: pageCanvasRef.value?.pendingTextEdit,
  }))
)
const hasBlockingDialog = computed(
  () =>
    mobileToolsOpen.value ||
    isRenaming.value ||
    isTemplatesModalOpen.value ||
    isPdfReadyOpen.value ||
    isBlankExportOpen.value ||
    confirmPrivateSave.value ||
    isShareModalOpen.value ||
    isConflictModalOpen.value ||
    pendingLeave.value !== null ||
    confirmNew.value ||
    Boolean(replacement.value) ||
    Boolean(pendingProject.value)
)
const surveys = useCreatorSurveys(
  () =>
    hasBlockingDialog.value ||
    isEditingText.value ||
    isDragActive.value ||
    isExporting.value ||
    isExportingFile.value ||
    isImportingFile.value ||
    isSaving.value ||
    isStartingHandoff.value ||
    isLeaving.value ||
    toast.toasts.value.length > 0,
  () => Boolean(failedSave.value?.quota && failedSave.value.canUpgrade)
)
const milestones = useEditorMilestones(surveys.firstEdit)
const {
  canUndo,
  canRedo,
  undo: undoEdit,
  redo,
  groupSliderDrag,
} = useDesignHistory(milestones.edit)

// Keep one document outside canvas history, only until the new draft is used.
const discarded = shallowRef<{
  snapshot: ZineSnapshot
  previewGuides: boolean
  restoreSave: () => void
  release: () => void
}>()
function forgetDiscardedDraft() {
  discarded.value?.release()
  discarded.value = undefined
}
watch([hasDraft, isCloudDraft], ([started, cloud]) => {
  if (started || cloud) forgetDiscardedDraft()
})
onBeforeUnmount(forgetDiscardedDraft)

function undo() {
  if (!discarded.value) return undoEdit()
  if (isSaving.value) return
  const { snapshot, previewGuides, restoreSave } = discarded.value
  restoreProject(snapshot)
  restoreSave()
  state.value.previewGuides = previewGuides
}

watch(
  () => ready.value && showIntro.value,
  (visible) => {
    if (visible) trackZineEvent('zine_intro_viewed')
  },
  { flush: 'post' }
)

function chooseIntro(choice: 'upload' | 'blank' | 'templates' | 'file') {
  trackZineEvent('zine_intro_choice', { choice })
  if (choice === 'upload') return openFilePicker('empty_state_button')
  if (choice === 'file') return openFanzinePicker('empty_state')
  if (choice === 'templates') return openTemplatesModal()
  introDismissed.value = true
}

const cloudRecovery = computed(() => Boolean(failedSave.value || conflictInfo.value))
const saveMenu = ref<InstanceType<typeof DropdownMenu>>()
const saveMenuItems = computed<DropdownItem[]>(() => {
  const items: DropdownItem[] = [
    {
      label: t(currentUser.value ? 'zines.actions.saveToCloud' : 'zines.actions.signInToSave'),
      icon: 'i-lucide-cloud-upload',
      disabled: isSaving.value || cloudRecovery.value,
      onSelect: handleCloudSaveButton,
    },
    {
      label: t('reader.actions.downloadFanzine'),
      icon: 'i-lucide-file-down',
      disabled: isExportingFile.value,
      onSelect: () => exportFanzine('topbar_menu'),
    },
  ]
  if (isCloudPreview.value) {
    items.push({
      label: t('zines.actions.fileOnly'),
      icon: 'i-lucide-file',
      onSelect: workInFileOnly,
    })
  }
  return items
})
const modifierKey =
  typeof window !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl'

let pickerInputMethod: ImageInputMethod = 'file_picker'
let fanzinePickerInputMethod: FanzineImportInputMethod = 'topbar_menu'
let desktopMediaQuery: MediaQueryList | null = null
let removeDesktopMediaQueryListener: (() => void) | null = null
let unsubscribeLaunchFiles: (() => void) | null = null
let preloadedFoldGuideImage: HTMLImageElement | null = null

const fileMenuItems = computed<DropdownItem[]>(() => {
  const items: DropdownItem[] = []

  if (currentUser.value) {
    items.push({
      label: t('zines.nav.myFanzines'),
      icon: 'i-lucide-book-open',
      onSelect: () => {
        router.visit(localizedVisit('zines.index'))
      },
    })
    const canSaveOriginal = isCloudDraft.value && failedSave.value?.asCopy && !conflictInfo.value
    if (canSaveOriginal) {
      items.push({
        label: t('zines.actions.saveOriginal'),
        icon: 'i-lucide-cloud-upload',
        onSelect: handleCloudSaveButton,
      })
    }
    if (isCloudDraft.value && !failedSave.value?.asCopy) {
      items.push({
        label: t('zines.actions.saveCopy'),
        icon: 'i-lucide-copy',
        onSelect: () => {
          pageCanvasRef.value?.commitTextEdit()
          void saveToCloud({ forceNew: true })
        },
      })
    }
  }

  if (isCloudDraft.value || hasContent.value) {
    items.push({
      label: hasUnpublishedChanges.value ? t('zines.share.updateShort') : t('zines.actions.share'),
      icon: 'i-lucide-share',
      onSelect: handleShareButton,
    })
  }

  if (!isDesktopLayout.value && !showIntro.value) {
    items.push({
      label: t('editor.topbar.templates'),
      icon: 'i-lucide-layout-template',
      onSelect: openTemplatesModal,
    })
  }
  items.push({
    label: t('editor.file.open'),
    icon: 'i-lucide-folder-open',
    onSelect: () => openFanzinePicker('topbar_menu'),
  })
  if (currentUser.value && !isOffline.value) {
    items.push({
      label: t('editor.file.importCloud'),
      icon: 'i-lucide-cloud-upload',
      onSelect: () => importFileInput.value?.click(),
    })
  }
  if (isCloudDraft.value && !isOffline.value && !cloudRecovery.value) {
    items.push({
      label: t('editor.file.replacement.action'),
      icon: 'i-lucide-file-archive',
      onSelect: () => {
        pageCanvasRef.value?.commitTextEdit()
        replacementInput.value?.click()
      },
    })
  }

  if (isCloudDraft.value ? !cloudRecovery.value : tabOnly.value && hasProject.value) {
    items.push({
      label: t('zines.actions.newFanzine'),
      icon: 'i-lucide-plus',
      onSelect: () => {
        pageCanvasRef.value?.commitTextEdit()
        confirmNew.value = true
      },
    })
  }
  return items
})

const visibleSaveStatus = computed(() => {
  if (isReplacing.value) return 'saving'
  if (
    (saveStatus.value === 'saved' || isCloudPreview.value) &&
    (pageCanvasRef.value?.hasPendingText ||
      hasPendingImages.value ||
      hasPendingFont.value ||
      pendingTitle.value !== undefined)
  )
    return 'dirty'
  return saveStatus.value
})
const hasUnsavedCloudChanges = computed(() => !['idle', 'saved'].includes(visibleSaveStatus.value))
const hasUnsavedChanges = computed(
  () =>
    hasPendingImages.value ||
    hasPendingFont.value ||
    pendingTitle.value !== undefined ||
    hasUnsavedCloudChanges.value ||
    (ready.value && !isCloudDraft.value && hasProject.value)
)

watch(
  hasUnsavedChanges,
  (dirty) => {
    updateBlocked.value = dirty
  },
  { flush: 'sync' }
)
onBeforeUnmount(() => {
  updateBlocked.value = false
})

const cloudStatusLabel = computed(() => {
  if (failedPreparation.value) return t('zines.errors.handoffFailed')
  if (isCloudDraft.value && isOffline.value) return t('zines.saveStatus.offline')
  switch (visibleSaveStatus.value) {
    case 'saving':
      return t('zines.saveStatus.saving')
    case 'dirty':
      return t('zines.local.tab')
    case 'error':
      if (failedSave.value?.expired) return t('zines.saveStatus.expired')
      if (failedSave.value?.accountChanged) return t('zines.recovery.accountChanged')
      if (failedSave.value?.quota === 'images')
        return t(
          state.value.fonts?.length ? 'zines.recovery.storageLimit' : 'zines.recovery.imageLimit'
        )
      if (failedSave.value?.fontFailure) return t('zines.recovery.fontSave')
      return t('zines.saveStatus.error')
    case 'conflict':
      return t('zines.saveStatus.conflict')
    case 'saved':
      return t('zines.saveStatus.saved')
    default:
      return ''
  }
})

async function handleCloudSaveButton() {
  pageCanvasRef.value?.commitTextEdit()
  if (!currentUser.value) {
    await prepareGuestSignInHandoff('save')
    return
  }
  await saveToCloud()
}

function retryCloudSave() {
  pageCanvasRef.value?.commitTextEdit()
  if (failedPreparation.value) return prepareGuestSignInHandoff(failedPreparation.value)
  void saveToCloud({ forceNew: failedSave.value?.asCopy })
}

async function handleShareButton() {
  if (warnIfFontLoading()) return
  pageCanvasRef.value?.commitTextEdit()
  await nextTick()
  if (!isCloudDraft.value) {
    if (isSaving.value) {
      shareAfterSave = true
      return
    }
    // A queued first save must not create the copy while the creator decides
    // or after they decline it. Confirmation starts the save explicitly.
    if (visibleSaveStatus.value === 'dirty') workInFileOnly()
    confirmPrivateSave.value = true
    return
  }
  // Existing reader links must remain manageable even if a private save fails.
  // Never send the edits for a failed copy to its original.
  if (cloudPublication.value || failedSave.value?.asCopy || visibleSaveStatus.value === 'saved') {
    isShareModalOpen.value = true
    return
  }
  await saveForSharing()
}

async function saveForSharing() {
  confirmPrivateSave.value = false
  if (!currentUser.value) {
    await prepareGuestSignInHandoff('publish')
    return
  }
  if (hasPendingImages.value) {
    toast.add({ color: 'warning', title: t('editor.file.errors.imagesLoading') })
    return
  }
  shareAfterSave = true
  await saveToCloud({ mode: 'share', silent: true })
}

function reloadLatestCloudVersion() {
  if (!cloudZineId.value) return
  // Reload is the explicit discard choice in the conflict dialog.
  const target = localizedZineEditVisit(cloudZineId.value)
  reloadConflict(() => router.visit(target))
}

async function saveConflictAsCopy() {
  isConflictModalOpen.value = false
  await saveToCloud({ forceNew: true })
}

const pendingFile = computed(() =>
  pendingProject.value?.kind === 'file' ? pendingProject.value.file : undefined
)
const projectDialog = computed(() => {
  const project = pendingProject.value
  if (!project) return { title: '', body: '', confirmLabel: '' }
  const discard = hasUnsavedChanges.value
  if (project.kind === 'template') {
    return {
      title: t('editor.starters.confirmTitle', { template: templateName(project.id) }),
      body: t('editor.starters.confirmBody'),
      confirmLabel: t(discard ? 'editor.starters.discardStart' : 'editor.starters.confirmStart'),
    }
  }
  if (importError.value) {
    return {
      title: t('editor.file.importUnavailable'),
      body: importError.value,
      confirmLabel: t('editor.file.confirmOpen'),
      retryLabel: project.importCopy ? t('zines.recovery.retry') : undefined,
    }
  }
  const name = project.file.displayName
  if (project.importCopy) {
    return {
      title: t('editor.file.importTitle', { name }),
      body: t('editor.file.importBody'),
      confirmLabel: t(discard ? 'editor.file.discardImport' : 'editor.file.importCloud'),
    }
  }
  return {
    title: t('editor.file.confirmTitle', { name }),
    body: t('editor.file.confirmBody'),
    confirmLabel: t(discard ? 'editor.file.discardOpen' : 'editor.file.confirmOpen'),
  }
})

const pageTitle = computed(() => pageLabel(state.value.selectedPageId))
const activeReviewExportFormat = computed<PdfExportFormat>(() => {
  if (exportMode.value === 'print') return 'print_sheet'
  if (exportMode.value === 'social') return 'social_carousel'
  return digitalLayout.value === 'spreads' ? 'digital_spreads' : 'digital_pages'
})

const reviewDownloadLabel = computed(() => {
  if (exportMode.value === 'social') return t('editor.review.downloadZip')
  if (exportMode.value === 'digital') return t('editor.topbar.downloadDigital')
  return t('editor.review.downloadPrint')
})
const reviewError = computed(() => (isPdfReadyOpen.value ? '' : exportError.value))
const downloadAction = computed(() =>
  reviewError.value ? t('editor.export.retry') : reviewDownloadLabel.value
)
watch(
  [
    mode,
    state,
    isPdfReadyOpen,
    activeReviewExportFormat,
    socialAspect,
    socialBackdrop,
    () => state.value.exportGuides,
    () => state.value.exportSafeMargins,
  ],
  resetExportFeedback
)
const reviewShare = computed(() => {
  if (!isCloudDraft.value && !hasContent.value) return
  const label = hasUnpublishedChanges.value
    ? t('zines.share.updateShort')
    : t('editor.review.shareLink')
  return {
    label,
    disabled: isSaving.value || isStartingHandoff.value || isExporting.value,
  }
})
const mobileDrawerTitle = computed(() => {
  if (selectedElement.value) return t('editor.settings.title')
  return inspectorTab.value === 'layouts'
    ? t('editor.layouts.title')
    : t('editor.inspector.tabPage')
})
const mobileDrawerDescription = computed(() => {
  if (selectedElement.value) return t('editor.settings.description')
  return inspectorTab.value === 'layouts'
    ? t('editor.settings.layoutsDescription')
    : t('editor.settings.pageDescription')
})
const isSocialPreview = computed(() => exportMode.value === 'social')
const isSheetPreview = computed(() => exportMode.value === 'print' && !showFolded.value)
const reviewHeading = computed(() => {
  if (isSocialPreview.value) return t('editor.review.social.previewHeading')
  if (exportMode.value === 'digital') return t('editor.review.digital.previewHeading')
  return t('editor.review.heading')
})
const socialSlideDimensions = computed(() => getSocialSlideSize(socialAspect.value))
const reviewFormat = computed(() => {
  if (isSocialPreview.value) {
    const { width, height } = socialSlideDimensions.value
    return t('editor.review.social.previewMeta', {
      current: socialSlideIndex.value + 1,
      total: READING_SPREADS.length,
      width,
      height,
      backdrop: t(`editor.review.social.backdrops.${socialBackdrop.value}`),
    })
  }

  if (exportMode.value === 'digital') return t(`editor.review.digital.${digitalLayout.value}`)
  return showFolded.value ? t('editor.review.readerFormat') : t('editor.review.format')
})
const reviewStageClass = computed(() => {
  if (isSocialPreview.value) return 'is-social'
  return isSheetPreview.value ? 'is-sheet' : 'is-reader'
})

const pageMeta = computed(() => {
  const facing = facingPageId.value
  const pairing = facing
    ? t('editor.canvas.facing', { page: pagePlace(facing) })
    : state.value.selectedPageId === 'front-cover'
      ? t('editor.canvas.frontCoverAlone')
      : t('editor.canvas.backCoverAlone')

  return `${pairing} · ${PANEL_SIZE_LABEL}`
})

// Eight ticks in reading order; a tick fills when its page has content.
const pageTicks = computed(() => PAGE_IDS.map((pageId) => filledPageIds.value.includes(pageId)))

const hasFillableShapeOnPage = computed(() =>
  currentPageElements.value.some(isFillableShapeElement)
)

// When dragging a single image over a page that has fillable shapes, keep the canvas
// visible so the user can drop directly into a rectangle or circle.
const showDesignDropOverlay = computed(
  () => isDragActive.value && !isShapeImageDrag(hasFillableShapeOnPage.value)
)

// Only shortcuts that exist are listed.
const hints = computed(() => {
  if (isEditingText.value) {
    return [
      { key: 'Esc', label: t('editor.hints.cancel') },
      { key: `${modifierKey} Enter`, label: t('editor.hints.finish') },
    ]
  }

  if (selectedElement.value) {
    return [
      { key: t('editor.hints.deleteKey'), label: t('editor.hints.delete') },
      { key: 'Esc', label: t('editor.hints.deselect') },
    ]
  }

  return []
})

function openFilePicker(inputMethod: ImageInputMethod) {
  pickerInputMethod = inputMethod
  fileInput.value?.click()
}

function openFanzinePicker(inputMethod: FanzineImportInputMethod = 'topbar_menu') {
  fanzinePickerInputMethod = inputMethod
  fanzineFileInput.value?.click()
}

async function handleFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  input.value = ''

  if (files.length === 0) return

  await processImageFiles(files, { inputMethod: pickerInputMethod })
}

function canSwitchProject() {
  return (
    !disposed &&
    !isLeaving.value &&
    !privateTabLocked.value &&
    !isStartingHandoff.value &&
    !replacement.value &&
    !pendingProject.value &&
    !pendingLeave.value &&
    !confirmNew.value &&
    !confirmPrivateSave.value &&
    !isShareModalOpen.value
  )
}

async function prepareReplacement(event: Event) {
  const input = event.target as HTMLInputElement
  const source = input.files?.[0]
  input.value = ''
  const target = cloudZineId.value
  if (!source || !target || !canSwitchProject() || isOffline.value) return
  if (hasPendingImages.value) {
    toast.add({ color: 'warning', title: t('editor.file.errors.imagesLoading') })
    return
  }
  const file = await prepareFanzineFile(source, 'topbar_menu')
  if (!file) return
  if (!canSwitchProject() || cloudZineId.value !== target || isOffline.value || cloudRecovery.value)
    return discardPreparedFile(file)
  replacementError.value = file.cloudImportError ? 'image' : undefined
  replacement.value = { file, filename: source.name }
  if (hasUnsavedCloudChanges.value) await saveToCloud({ silent: true })
}

function cancelReplacement() {
  const checkLatest =
    replacement.value && ['unknown', 'conflict'].includes(replacementError.value ?? '')
  if (replacement.value) discardPreparedFile(replacement.value.file)
  replacement.value = undefined
  if (
    checkLatest &&
    !disposed &&
    !cloudRecovery.value &&
    !isOffline.value &&
    !privateTabLocked.value
  )
    void connectionChanged(false)
}

async function confirmReplacement() {
  const pending = replacement.value
  if (
    !pending ||
    isReplacing.value ||
    isExportingFile.value ||
    isLeaving.value ||
    hasUnsavedCloudChanges.value
  )
    return
  if (rejected.value) {
    replacement.value = undefined
    openProject({ kind: 'file', file: pending.file })
    return
  }
  if (isOffline.value || privateTabLocked.value) return
  const result = await replaceFromFile(pending)
  if (replacement.value !== pending) return
  if (result !== 'saved') {
    replacementError.value = result
    return
  }
  if (pending.file.previewUrl) URL.revokeObjectURL(pending.file.previewUrl)
  replacement.value = undefined
  toast.add({ title: t('editor.file.replacement.success') })
}

async function openFanzineFile(
  file: File,
  inputMethod: FanzineImportInputMethod,
  importFor?: number
) {
  if (!canSwitchProject()) return
  const prepared = await prepareFanzineFile(file, inputMethod)
  if (!prepared) return
  if (!canSwitchProject()) return discardPreparedFile(prepared)
  if (importFor && prepared.cloudImportError) {
    pendingProject.value = { kind: 'file', file: prepared }
    importError.value = prepared.cloudImportError
    return
  }
  requestProject({
    kind: 'file',
    file: prepared,
    importCopy: importFor ? prepareCloudImport(prepared.document, importFor) : undefined,
  })
}

function requestTemplate(id: StarterTemplateId, inputMethod: TemplateInputMethod = 'picker') {
  if (!canSwitchProject() || isImportingFile.value) return false
  return requestProject({ kind: 'template', id, inputMethod })
}

function requestProject(project: IncomingProject) {
  mobileToolsOpen.value = false
  if (
    isCloudDraft.value ||
    hasProject.value ||
    hasPendingImages.value ||
    hasUnsavedCloudChanges.value ||
    pendingTitle.value !== undefined
  ) {
    pendingProject.value = project
    return false
  }
  openProject(project)
  return true
}

function cancelProjectSwitch() {
  if (importingCopy.value) {
    // The server might already have committed. Keep the key for an explicit retry.
    importingCopy.value.abort()
    importingCopy.value = undefined
    if (!disposed) {
      importError.value = t('editor.file.importFailed')
      return
    }
  }
  importError.value = ''
  if (pendingFile.value) discardPreparedFile(pendingFile.value)
  pendingProject.value = undefined
}

function confirmProjectSwitch() {
  const project = pendingProject.value
  if (!project) return
  if (importError.value && project.kind === 'file') {
    importError.value = ''
    const separate: IncomingProject = { kind: 'file', file: project.file }
    if (hasUnsavedChanges.value) {
      pendingProject.value = separate
      return
    }
    return openProject(separate)
  }
  return openProject(project)
}

async function openProject(project: IncomingProject) {
  if (importingCopy.value) return
  let attach: (() => void) | undefined
  if (project.kind === 'file' && project.importCopy) {
    pendingProject.value = project
    const controller = new AbortController()
    importingCopy.value = controller
    importError.value = ''
    const result = await project.importCopy(controller.signal)
    if (controller.signal.aborted) return
    importingCopy.value = undefined
    if (pendingProject.value !== project || disposed || isLeaving.value) return
    if (!result?.attach) {
      if (result?.retry === false) pendingProject.value = { kind: 'file', file: project.file }
      importError.value = result?.error ?? t('editor.file.importFailed')
      return
    }
    attach = result.attach
  }
  pendingProject.value = undefined
  if (project.kind === 'file') {
    openPreparedFile(project.file, hasProject.value || hasPendingImages.value, attach)
    return
  }
  // A starter chosen on the blank canvas keeps the destination already
  // shown there, including a file-only choice made before opening the picker.
  const separate = isCloudDraft.value || hasProject.value || hasPendingHandoff.value
  const cloud = separate ? navigator.onLine : isCloudPreview.value
  applyTemplate(project.id, project.inputMethod)
  if (cloud) startCloudPreview()
}

async function handleFanzineFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''

  if (!file) return

  if (input === importFileInput.value) {
    if (currentUser.value) await openFanzineFile(file, 'topbar_menu', currentUser.value.id)
    return
  }
  await openFanzineFile(file, fanzinePickerInputMethod)
}

async function handleAddTextElement(inputMethod: AddInputMethod) {
  const pageId = state.value.selectedPageId

  const elementId = addTextElement(t('editor.canvas.defaultText'))
  trackZineEvent('zine_text_element_added', {
    page_id: pageId,
    element_count: elementCount.value,
    input_method: inputMethod,
  })

  await nextTick()
  await pageCanvasRef.value?.startTextEditing(elementId, { selectAll: true })
}

function handleAddShapeElement(kind: ShapeKind, inputMethod: AddInputMethod) {
  const pageId = state.value.selectedPageId

  addShapeElement(kind)
  trackZineEvent('zine_shape_element_added', {
    page_id: pageId,
    shape: kind,
    element_count: elementCount.value,
    input_method: inputMethod,
  })
}

function openMobileTools(tab: InspectorTab) {
  inspectorTab.value = tab
  mobileToolsOpen.value = true
}

function openTemplatesModal() {
  isTemplatesModalOpen.value = true
}

function goToPage(pageId: (typeof PAGE_IDS)[number] | null) {
  if (pageId) selectTrackedPage(pageId, { input_method: 'page_arrows' })
}

function warnIfFontLoading() {
  if (!hasPendingFont.value) return false
  toast.add({ color: 'warning', title: t('editor.file.errors.fontLoading') })
  return true
}

function openReview() {
  if (warnIfFontLoading()) return
  selectElement(null)
  mobileToolsOpen.value = false
  mode.value = 'review'

  // Preload and keep a reference to the fold-guide bitmap before the user taps
  // Download PDF so iOS Safari's blob download navigation cannot abort the fetch.
  if (typeof window !== 'undefined') {
    const src = localizedImage('/images/fold-guide.webp')
    if (preloadedFoldGuideImage?.getAttribute('src') !== src) {
      const image = new Image()
      image.src = src
      preloadedFoldGuideImage = image
    }
  }
}

function backToDesign() {
  isPdfReadyOpen.value = false
  mode.value = 'design'
}

function requestDownload(inputMethod: ExportInputMethod) {
  if (isExporting.value) return
  if (filledPageIds.value.length === 0) {
    isPdfReadyOpen.value = false
    resetExportFeedback()
    isBlankExportOpen.value = true
    return
  }
  void downloadPdf(inputMethod)
}

async function downloadPdf(inputMethod: ExportInputMethod) {
  const context = exportContext.value
  const blank = isBlankExportOpen.value
  isBlankExportOpen.value = false
  const format = inputMethod === 'review' ? activeReviewExportFormat.value : lastExportFormat.value
  const options =
    format === 'social_carousel' && inputMethod === 'review'
      ? {
          socialAspect: socialAspect.value,
          socialBackdrop: socialBackdrop.value,
        }
      : undefined
  const exported = await exportPdf(inputMethod, format, options)

  // The editor can return to review with new edits before an older snapshot downloads.
  if (!exported || inputMethod !== 'review' || context !== exportContext.value) return
  if (blank) {
    toast.add({ title: t('editor.review.blank.downloaded') })
    return
  }
  isPdfReadyOpen.value = true
  surveys.exported()
}

function handleShellDragEnter(event: DragEvent) {
  if (!isFileDrag(event)) return
  markDragEnter(event)
}

function handleShellDragOver(event: DragEvent) {
  if (!isFileDrag(event)) return
  event.preventDefault()
}

function handleShellDragLeave(event: DragEvent) {
  if (!isFileDrag(event)) return
  markDragLeave()
}

// Capture project files before the canvas and page tiles handle individual images.
function handleProjectDrop(event: DragEvent) {
  const file = Array.from(event.dataTransfer?.files ?? []).find(isFanzineFile)
  if (!file) return
  event.preventDefault()
  event.stopPropagation()
  resetDrag()
  void openFanzineFile(file, 'drag_drop')
}

function handleShellDrop(event: DragEvent) {
  if (!isFileDrag(event)) return
  event.preventDefault()
  resetDrag()
  const files = Array.from(event.dataTransfer?.files ?? [])
  void processImageFiles(files, { inputMethod: 'drag_drop', dropTarget: 'shell' })
}

function preventDefaultFileDragOver(event: DragEvent) {
  if (event.dataTransfer?.types.includes('Files')) event.preventDefault()
}

function preventDefaultFileDrop(event: DragEvent) {
  if (event.dataTransfer?.types.includes('Files')) event.preventDefault()
}

function recoverBrowserDraft(snapshot: ZineSnapshot) {
  if (!canSwitchProject() || hasUnsavedChanges.value || isCloudDraft.value || hasProject.value)
    return
  // Treat the detached copy like an opened file. Clearing its last item must
  // still protect the change and its Undo history.
  snapshot.documentMeta.createdAt ??= new Date().toISOString()
  restoreProject(snapshot)
  privateEditor.value = Boolean(currentUser.value)
  toast.add({ title: t('zines.local.recovered'), description: t('zines.local.keep') })
  void ensureZineFontsLoaded(Object.values(state.value.elements))
}

function downloadDraftBackup() {
  return exportFanzine(isCloudDraft.value ? 'cloud_recovery' : 'local_recovery', {
    beforeDiscard: true,
    pendingTitle: pendingTitle.value,
  })
}

// A first cloud save can finish while the local discard dialog is open.
watch(cloudZineId, () => {
  confirmNew.value = false
  cancelReplacement()
})
watch(cloudRecovery, (failed) => {
  if (!failed) return
  cancelReplacement()
  if (isCloudDraft.value) confirmNew.value = false
})

function startNewFanzine() {
  if (!confirmNew.value || isLeaving.value || isExportingFile.value) return
  confirmNew.value = false

  if (isCloudDraft.value) {
    if (visibleSaveStatus.value !== 'saved') return
    refreshCloudOnBack()
    router.visit(localizedVisit('editor', { draft: 'new' }))
    return
  }

  if (!tabOnly.value || !hasProject.value) return
  const previousElementCount = elementCount.value
  const snapshot = captureSnapshot()
  const restoreSave = captureFirstSave()
  const { previewGuides } = state.value
  const release = retainSnapshotObjectUrls(snapshot)
  resetZine()
  if (navigator.onLine) startCloudPreview()
  discarded.value = { snapshot, previewGuides, restoreSave, release }
  introDismissed.value = false
  trackZineEvent('zine_reset_confirmed', {
    previous_element_count: previousElementCount,
    element_count: elementCount.value,
  })
}

function handleKeydown(event: KeyboardEvent) {
  if (privateTabLocked.value || isImportingFile.value) return
  if (isLeaving.value || isStartingHandoff.value || event.defaultPrevented || event.isComposing)
    return
  const target = event.target as HTMLElement | null
  if (document.querySelector('[role="dialog"].my-fonts')) return
  // Radios and sliders are inputs, but nobody types in them.
  const isTyping =
    target?.isContentEditable ||
    target?.matches('textarea, select, input:not([type="radio"], [type="range"])')

  // The canvas is not on screen in review and is covered by the drawer on mobile, so
  // its shortcuts are off there: Esc closes the drawer without dropping the selection.
  // An open menu ("+ Shape") or listbox (font selector) has the keyboard: Esc closes it
  // and Delete does nothing.
  const inMenu = Boolean(target?.closest('[role="menu"], [role="listbox"]'))
  const key = event.key.toLowerCase()
  const shortcut = (event.metaKey || event.ctrlKey) && !event.altKey
  if (shortcut && !hasBlockingDialog.value) {
    if (key === 's') {
      event.preventDefault()
      if (isCloudDraft.value && currentUser.value) {
        saveMenu.value?.close()
        void handleCloudSaveButton()
      } else {
        saveMenu.value?.show()
      }
      return
    }
    if (key === 'o' && !isTyping && !isEditingText.value) {
      event.preventDefault()
      openFanzinePicker('keyboard')
      return
    }
  }

  if (
    isTyping ||
    inMenu ||
    isEditingText.value ||
    mode.value !== 'design' ||
    hasBlockingDialog.value
  ) {
    return
  }

  const redoWithY = key === 'y' && event.ctrlKey && !event.metaKey && !event.shiftKey
  if (shortcut && (key === 'z' || redoWithY)) {
    if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return

    event.preventDefault()
    if (event.shiftKey || redoWithY) redo()
    else undo()
    return
  }

  if (event.key === 'Escape') {
    selectElement(null)
  }

  if ((event.key === 'Delete' || event.key === 'Backspace') && selectedElement.value) {
    event.preventDefault()
    removeSelected('keyboard')
  }
}

watch(isTemplatesModalOpen, (isOpen) => {
  if (!isOpen) return
  mobileToolsOpen.value = false
})

watch(
  () => [
    state.value.elements,
    state.value.pageElementIds,
    state.value.pageStyles,
    state.value.exportGuides,
    state.value.exportSafeMargins,
    state.value.documentMeta?.title,
  ],
  () => {
    revision.value++
    markDirtyAndScheduleAutosave()
  },
  { deep: true }
)

watch([isEditingText, hasPendingFont], ([editing, loading]) => {
  if (editing || loading || saveStatus.value !== 'dirty') return
  markDirtyAndScheduleAutosave()
})

watch(
  () => pageCanvasRef.value?.pendingTextEdit,
  () => {
    revision.value++
  }
)

// The store advances the generation before installing independent pages. Detach synchronously
// so save watchers and late responses cannot use the old destination.
watch(
  documentGeneration,
  () => {
    downloadRevision.value = undefined
    // Even an empty imported file starts a different undo history.
    forgetDiscardedDraft()
    if (!ready.value || disposed) return
    if (remixNotice) toast.remove(remixNotice)
    shareAfterSave = false
    confirmPrivateSave.value = false
    resetView()
    forgetLayouts()
    isRenaming.value = false
    // A confirmed replacement resets canvas history but keeps its cloud destination.
    if (isReplacing.value) return
    if (isCloudDraft.value) {
      detachCloudDraft()
      emit('detach')
      return
    }
    discardPendingHandoff()
    resetCloudContext()
  },
  { flush: 'sync' }
)

// An initial create can acknowledge an older snapshot. Keep the sign-in snapshot
// until the follow-up save, including any text still being typed, succeeds.
watch(
  [visibleSaveStatus, pendingProject, replacement],
  ([status, project, pendingReplacement]) => {
    if (!isCloudDraft.value || status !== 'saved') return
    discardPendingHandoff()
    // A project switch clears the previous Share request. Only resume it on cancellation.
    if (shareAfterSave && !project && !pendingReplacement) {
      shareAfterSave = false
      isShareModalOpen.value = true
    }
  },
  { flush: 'post' }
)

const { reloadConflict, refreshCloudOnBack, isLeaving, pendingLeave, confirmLeave } =
  useCloudNavigation(hasUnsavedChanges, isStartingHandoff)

watch([saveStatus, isExportingFile], ([status, exporting]) => {
  // A requested exit can become safe while the creator is deciding.
  if (status === 'saved' && !hasUnsavedChanges.value && !exporting && pendingLeave.value)
    confirmLeave()
})

function handleVisibilityChange() {
  if (document.visibilityState !== 'hidden' || saveStatus.value !== 'dirty') return
  void saveToCloud({ silent: true })
}

function showRemixRecovery() {
  remixNotice = toast.add({
    color: 'error',
    title: t('reader.remixUnavailable'),
    description: t('reader.remixRecovery'),
    duration: 0,
    actions: [{ label: t('editor.file.open'), onClick: () => openFanzinePicker() }],
  }).id
}

onMounted(async () => {
  const onlineStart = !props.offlineStart && navigator.onLine
  resetView()
  const query = new URLSearchParams(window.location.search)
  const requestedTemplate = resolveStarterTemplateId(query.get('template'))
  const requestedRemix = query.get('source') === 'remix'
  let origin = props.initialZine ? 'cloud' : 'blank'
  if (props.initialZine) {
    forgetLayouts()
    try {
      await hydrateCloudZine(props.initialZine)
    } catch (error) {
      if (props.initialZine.document.schemaVersion !== 2) throw error
      fontLoadFailed.value = true
      return
    }
    if (disposed) return
  } else if (props.offlineStart) {
    resetSession()
    if (requestedRemix) showRemixRecovery()
  } else {
    resetSession()
    const action = query.get('draft')
    const handoff =
      action || requestedTemplate || query.get('source') === 'pwa-file'
        ? null
        : await consumePendingHandoff({
            remix: requestedRemix,
            editorSignIn: page.flash?.editorSignIn,
            userId: currentUser.value?.id,
          })
    if (disposed) return
    await nextTick()
    if (disposed) return
    if (onlineStart && (!handoff || handoff.kind === 'remixFailed')) startCloudPreview()
    if (handoff?.kind === 'remixFailed') {
      showRemixRecovery()
    } else if (handoff?.kind === 'remix') {
      privateEditor.value = handoff.intent === 'owner_remix' && Boolean(currentUser.value)
      origin = handoff.intent === 'remix' ? 'remix' : 'local'
      if (onlineStart) startCloudPreview()
      if (handoff.intent === 'remix') trackZineEvent('zine_remix_completed')
    } else if (handoff?.kind === 'cloud') {
      // A failed sign-in save may stay at /editor until the owner retries it.
      privateEditor.value = true
      origin = 'handoff'
      shareAfterSave = handoff.intent === 'publish'
      if (!failedSave.value) void saveToCloud({ silent: shareAfterSave })
    } else if (query.get('source') === 'reader') {
      origin = 'reader'
    }
    if (action || query.has('signIn') || origin === 'reader' || requestedRemix)
      window.history.replaceState(window.history.state, '', window.location.pathname)
  }
  if (!props.initialZine && requestedTemplate && requestTemplate(requestedTemplate, 'url_param')) {
    origin = 'template'
  }
  ready.value = true
  desktopMediaQuery = window.matchMedia('(min-width: 1024px)')
  const syncDesktopLayout = () => {
    isDesktopLayout.value = Boolean(desktopMediaQuery?.matches)
    if (isDesktopLayout.value) {
      mobileToolsOpen.value = false
      isRenaming.value = false
    }
  }

  syncDesktopLayout()
  desktopMediaQuery.addEventListener('change', syncDesktopLayout)
  removeDesktopMediaQueryListener = () =>
    desktopMediaQuery?.removeEventListener('change', syncDesktopLayout)
  window.addEventListener('keydown', handleKeydown)
  window.addEventListener('dragover', preventDefaultFileDragOver)
  window.addEventListener('drop', preventDefaultFileDrop)
  document.addEventListener('visibilitychange', handleVisibilityChange)
  milestones.open(origin)
  surveys.open(
    !hasDraft.value && (origin === 'blank' || origin === 'reader'),
    Boolean(
      currentUser.value &&
      origin === 'blank' &&
      query.get('draft') === 'new' &&
      query.get('source') === 'library'
    )
  )
  trackZineEvent('zine_editor_opened', {
    origin,
    template_id: origin === 'template' ? requestedTemplate : undefined,
    layout: isDesktopLayout.value ? 'desktop' : 'mobile',
    initial_page_id: state.value.selectedPageId,
    page_count: Object.keys(state.value.pageElementIds).length,
    element_count: elementCount.value,
  })

  registerBeforeFanzineExport(async () => {
    pageCanvasRef.value?.commitTextEdit()
    // Flush the edit watchers before associating the file with this revision.
    await nextTick()
    const exporting = revision.value
    const generation = documentGeneration.value
    return () => {
      if (disposed || generation !== documentGeneration.value) return
      downloadRevision.value = exporting
      if (exporting === revision.value) forgetDiscardedDraft()
    }
  })

  unsubscribeLaunchFiles = subscribePwaLaunchFiles((file) => {
    void openFanzineFile(file, 'pwa_launch')
  })

  void prepareOfflineEditor()
})

onBeforeUnmount(() => {
  disposed = true
  privateEditor.value = false
  if (remixNotice) toast.remove(remixNotice)
  resetExportFeedback()
  removeDesktopMediaQueryListener?.()
  unsubscribeLaunchFiles?.()
  unsubscribeLaunchFiles = null
  registerBeforeFanzineExport(null)
  window.removeEventListener('keydown', handleKeydown)
  window.removeEventListener('dragover', preventDefaultFileDragOver)
  window.removeEventListener('drop', preventDefaultFileDrop)
  document.removeEventListener('visibilitychange', handleVisibilityChange)
  cancelProjectSwitch()
  cancelReplacement()
  resetDrag()
  discardPendingHandoff()
  resetSession()
})
</script>

<template>
  <section v-if="fontLoadFailed" class="editor-loading">
    <p role="alert">{{ t('zines.recovery.fontLoad') }}</p>
    <button type="button" class="ed-btn-primary" @click="reloadEditor">
      {{ t('zines.recovery.retry') }}
    </button>
  </section>
  <p v-else-if="!ready" role="status">{{ t('editorPage.loading') }}</p>
  <div
    v-else
    class="ed-shell"
    :inert="
      isLeaving || isStartingHandoff || isImportingFile || Boolean(importingCopy || replacement)
    "
    :class="[isDesktopLayout ? 'is-desktop' : 'is-mobile', `is-${mode}`]"
    @dragenter="handleShellDragEnter"
    @dragover="handleShellDragOver"
    @dragleave="handleShellDragLeave"
    @drop.capture="handleProjectDrop"
    @drop="handleShellDrop"
  >
    <input
      ref="fileInput"
      data-testid="image-file-input"
      class="hidden"
      type="file"
      accept="image/*,.heic,.heif"
      multiple
      @change="handleFileChange"
    />
    <input
      ref="fanzineFileInput"
      class="hidden"
      type="file"
      accept=".fanzine,application/vnd.fanzines+zip,application/zip"
      data-testid="fanzine-file-input"
      @change="handleFanzineFileChange"
    />
    <input
      ref="replacementInput"
      class="hidden"
      type="file"
      accept=".fanzine,application/vnd.fanzines+zip,application/zip"
      @change="prepareReplacement"
    />

    <input
      ref="importFileInput"
      class="hidden"
      type="file"
      accept=".fanzine,application/vnd.fanzines+zip,application/zip"
      @change="handleFanzineFileChange"
    />

    <header class="ed-topbar" data-testid="editor-topbar">
      <div class="topbar-left">
        <button
          v-if="mode === 'review' && !isDesktopLayout"
          type="button"
          class="review-back"
          @click="backToDesign"
        >
          <Icon name="i-lucide-arrow-left" aria-hidden="true" />
          {{ t('editor.topbar.backToDesign') }}
        </button>
        <EditorBrand v-else />
        <label
          v-if="isDesktopLayout"
          class="ed-field ed-title"
          :title="t('zines.renameModal.title')"
        >
          <Icon name="i-lucide-pencil" class="ed-field-label" aria-hidden="true" />
          <input
            v-model="zineTitle"
            type="text"
            maxlength="200"
            :placeholder="t('zines.untitled')"
            :aria-label="t('zines.renameModal.label')"
            :title="zineTitle || t('zines.untitled')"
            data-testid="editor-title-input"
          />
        </label>
      </div>

      <FlowSteps
        v-if="isDesktopLayout"
        :current="mode === 'design' ? 1 : isPdfReadyOpen ? 3 : 2"
        :export-mode="exportMode"
      />

      <div class="topbar-right">
        <template v-if="mode === 'design'">
          <button
            v-if="canInstall && isDesktopLayout"
            type="button"
            class="ed-btn-outline"
            @click="promptInstall"
          >
            <Icon name="i-lucide-download" aria-hidden="true" />
            {{ t('app.pwa.install') }}
          </button>
          <button
            type="button"
            class="history-btn"
            :aria-label="t('editor.topbar.undo')"
            :title="`${t('editor.topbar.undo')} (${modifierKey} Z)`"
            aria-keyshortcuts="Control+Z Meta+Z"
            :disabled="discarded ? isSaving : !canUndo"
            @click="undo"
          >
            <Icon name="i-lucide-undo-2" aria-hidden="true" />
          </button>
          <button
            type="button"
            class="history-btn"
            :aria-label="t('editor.topbar.redo')"
            :title="`${t('editor.topbar.redo')} (${modifierKey} Shift Z)`"
            aria-keyshortcuts="Control+Shift+Z Meta+Shift+Z Control+Y"
            :disabled="!canRedo"
            @click="redo"
          >
            <Icon class="redo" name="i-lucide-undo-2" aria-hidden="true" />
          </button>
          <template v-if="!isDesktopLayout">
            <MobileDesignMenu
              v-model:title="zineTitle"
              v-model:draft="renameDraft"
              v-model:renaming="isRenaming"
              :items="fileMenuItems"
              :preserve-editor="tabOnly && !hasUnsavedChanges"
              :can-change-language="!hasUnsavedCloudChanges"
              :cloud-zine-id="cloudZineId"
            />
          </template>
          <LocaleSwitch
            v-if="isDesktopLayout"
            class="lang"
            short
            :preserve-editor="tabOnly && !hasUnsavedChanges"
            :zine-id="cloudZineId ?? undefined"
            :disabled="hasUnsavedCloudChanges"
          />
          <DropdownMenu v-if="isDesktopLayout" side="bottom">
            <button type="button" class="ed-btn-outline" data-testid="editor-file-menu">
              <Icon name="i-lucide-folder-open" aria-hidden="true" />
              <span>{{ t('editor.file.menu') }}</span>
              <Icon name="i-lucide-chevron-down" class="menu-caret" aria-hidden="true" />
            </button>
            <template #menu="{ close }">
              <button
                v-for="item in fileMenuItems"
                :key="item.label"
                type="button"
                role="menuitem"
                class="ui-dropdown-item"
                tabindex="-1"
                @click="
                  () => {
                    close()
                    item.onSelect()
                  }
                "
              >
                <Icon
                  v-if="item.icon"
                  :name="item.icon"
                  class="ui-dropdown-icon"
                  aria-hidden="true"
                />
                <span>{{ item.label }}</span>
              </button>
              <LocalizedLink
                to="support"
                :qs="{ from: 'editor' }"
                target="_blank"
                rel="noopener noreferrer"
                role="menuitem"
                class="ui-dropdown-item"
                tabindex="-1"
                @click="close"
              >
                <Icon name="i-lucide-life-buoy" class="ui-dropdown-icon" aria-hidden="true" />
                <span>{{ t('editor.file.help') }}</span>
                <Icon
                  name="i-lucide-external-link"
                  class="ui-dropdown-external"
                  aria-hidden="true"
                />
              </LocalizedLink>
              <OfflineEditorStatus />
            </template>
          </DropdownMenu>
          <button
            v-if="isDesktopLayout"
            type="button"
            class="ed-btn-outline"
            @click="openTemplatesModal"
          >
            <Icon name="i-lucide-layout-template" aria-hidden="true" />
            {{ t('editor.topbar.templates') }}
          </button>
          <div
            v-if="isDesktopLayout"
            class="progress"
            role="img"
            :aria-label="
              t('editor.topbar.progressLabel', {
                filled: filledPageIds.length,
                total: PAGE_IDS.length,
              })
            "
          >
            <span class="ticks">
              <span
                v-for="(filled, index) in pageTicks"
                :key="index"
                class="tick"
                :class="{ 'is-on': filled }"
              />
            </span>
            <span>{{
              t('editor.topbar.progress', { filled: filledPageIds.length, total: PAGE_IDS.length })
            }}</span>
          </div>
          <ZineToggle v-else v-model="state.previewGuides" class="guides-tablet">
            {{ t('editor.topbar.guides') }}
          </ZineToggle>

          <button
            v-if="isDesktopLayout && (isCloudDraft || (currentUser && hasContent))"
            type="button"
            class="ed-btn-outline"
            :class="{ 'is-share-live': cloudPublication?.isPubliclyReadable }"
            :disabled="isSaving"
            data-testid="editor-share-btn"
            @click="handleShareButton"
          >
            <Icon name="i-lucide-share" aria-hidden="true" />
            <span>
              {{ hasUnpublishedChanges ? t('zines.share.updateShort') : t('zines.actions.share') }}
            </span>
          </button>
        </template>

        <DropdownMenu ref="saveMenu" :items="saveMenuItems" :menu-label="t('zines.actions.save')">
          <button
            type="button"
            class="ed-btn-outline"
            :class="{ 'mobile-save': !isDesktopLayout }"
            :aria-label="t('zines.actions.save')"
            aria-keyshortcuts="Control+S Meta+S"
          >
            <Icon name="i-lucide-save" aria-hidden="true" />
            <span>{{ t('zines.actions.save') }}</span>
            <Icon
              v-if="isDesktopLayout"
              name="i-lucide-chevron-down"
              class="menu-caret"
              aria-hidden="true"
            />
          </button>
          <template v-if="tabOnly && !isCloudPreview" #footer>
            <small class="save-hint">{{
              t(currentUser ? 'zines.local.tabHint' : 'zines.local.guestHint')
            }}</small>
          </template>
        </DropdownMenu>

        <button
          v-if="mode === 'design'"
          type="button"
          class="ed-btn-primary"
          :class="{
            'is-quiet': isDesktopLayout && filledPageIds.length === 0,
            'is-small': !isDesktopLayout,
          }"
          @click="openReview"
        >
          {{ t('editor.topbar.review') }}
          <Icon name="i-lucide-arrow-right" aria-hidden="true" />
        </button>
        <template v-else>
          <button v-if="isDesktopLayout" type="button" class="ed-btn-outline" @click="backToDesign">
            <Icon name="i-lucide-arrow-left" aria-hidden="true" />
            {{ t('editor.topbar.backToDesign') }}
          </button>
          <button
            v-else
            type="button"
            class="ed-btn-primary review-download"
            :aria-disabled="isExporting"
            :aria-busy="isExporting"
            @click="requestDownload('review')"
          >
            {{ downloadAction }}
            <Icon
              :name="isExporting ? 'i-lucide-loader-circle' : 'i-lucide-download'"
              :class="{ 'ed-spinning': isExporting }"
              aria-hidden="true"
            />
          </button>
        </template>
      </div>
    </header>

    <ExportError
      v-if="mode === 'review' && !isDesktopLayout && reviewError"
      class="mobile-export-error"
      :message="reviewError"
    />

    <BrowserDraftRecovery
      v-if="
        browserDraftDeadline &&
        !offlineStart &&
        !isCloudDraft &&
        !hasProject &&
        !hasUnsavedChanges &&
        !hasPendingHandoff &&
        !pendingProject &&
        !isImportingFile
      "
      @recover="recoverBrowserDraft"
    />
    <CloudSaveStatus
      :cloud="cloudStatusLabel"
      :preview="isCloudPreview"
      :tab-only="tabOnly && !isCloudPreview && !isSaving && !cloudStatusLabel"
      @file-only="workInFileOnly"
      @retry="retryCloudSave"
      @resolve="isConflictModalOpen = true"
    />

    <CreatorSurvey
      v-if="surveys.prompt.value"
      :prompt="surveys.prompt.value"
      @dismiss="surveys.dismiss"
      @answer="surveys.answer"
    />

    <div class="body">
      <PagesSidebar v-if="isDesktopLayout" class="pages-col" />

      <section v-if="mode === 'design'" class="canvas-area" :aria-label="t('editor.canvas.label')">
        <div v-if="isDesktopLayout" class="canvas-head">
          <div class="page-nav">
            <button
              type="button"
              class="nav-arrow"
              :aria-label="t('editor.canvas.previousPage')"
              :disabled="!previousPageId"
              @click="goToPage(previousPageId)"
            >
              <Icon name="i-lucide-chevron-left" aria-hidden="true" />
            </button>
            <div class="page-title">
              <h2>{{ pageTitle }}</h2>
              <p>{{ pageMeta }}</p>
            </div>
            <button
              type="button"
              class="nav-arrow"
              :aria-label="t('editor.canvas.nextPage')"
              :disabled="!nextPageId"
              @click="goToPage(nextPageId)"
            >
              <Icon name="i-lucide-chevron-right" aria-hidden="true" />
            </button>
          </div>

          <div class="view-controls">
            <div class="ed-segment is-fit" role="group" :aria-label="t('editor.canvas.viewLabel')">
              <button
                type="button"
                class="ed-segment-item"
                :class="{ 'is-active': !showsSpread }"
                :aria-pressed="!showsSpread"
                @click="prefersSpread = false"
              >
                <Icon name="i-lucide-file" aria-hidden="true" />
                <span class="view-label">{{ t('editor.canvas.viewPage') }}</span>
              </button>
              <button
                type="button"
                class="ed-segment-item"
                :class="{ 'is-active': showsSpread }"
                :aria-pressed="showsSpread"
                :disabled="!canShowSpread"
                :title="canShowSpread ? undefined : t('editor.canvas.noSpread')"
                @click="prefersSpread = true"
              >
                <Icon name="i-lucide-book-open" aria-hidden="true" />
                <span class="view-label">{{ t('editor.canvas.viewSpread') }}</span>
              </button>
            </div>
            <ZineToggle v-model="state.previewGuides">
              {{ t('editor.topbar.guides') }}
            </ZineToggle>
          </div>
        </div>

        <div v-else class="page-head">
          <button
            type="button"
            class="nav-arrow"
            :aria-label="t('editor.canvas.previousPage')"
            :disabled="!previousPageId"
            @click="goToPage(previousPageId)"
          >
            <Icon name="i-lucide-chevron-left" aria-hidden="true" />
          </button>
          <div class="page-title">
            <h2>{{ pageTitle }}</h2>
            <p>
              {{ t('editor.canvas.position', { current: pageIndex + 1, total: PAGE_IDS.length }) }}
            </p>
          </div>
          <button
            type="button"
            class="nav-arrow"
            :aria-label="t('editor.canvas.nextPage')"
            :disabled="!nextPageId"
            @click="goToPage(nextPageId)"
          >
            <Icon name="i-lucide-chevron-right" aria-hidden="true" />
          </button>
        </div>

        <div class="stage">
          <PageCanvas
            :key="documentGeneration"
            ref="pageCanvasRef"
            :spread="isDesktopLayout && showsSpread"
            :compact="!isDesktopLayout"
            :show-intro="showIntro"
            @request-upload="chooseIntro('upload')"
            @start-blank="chooseIntro('blank')"
            @open-templates="chooseIntro('templates')"
            @open-file="chooseIntro('file')"
          />
          <DropOverlay v-if="showDesignDropOverlay" />
        </div>

        <!-- Bottom bar keeps a fixed height so the canvas never jumps across selection or typing. -->
        <div
          v-if="isDesktopLayout"
          class="canvas-footer"
          :class="{
            'is-hidden': isDragActive,
            'has-selection': Boolean(selectedElement) && !isEditingText,
          }"
          data-testid="canvas-footer"
        >
          <div
            v-if="!isEditingText"
            class="canvas-dock ed-light"
            role="toolbar"
            :aria-label="t('editor.dock.label')"
            data-testid="canvas-add-dock"
          >
            <button type="button" class="dock-btn" @click="handleAddTextElement('canvas_dock')">
              <Icon name="i-lucide-type" aria-hidden="true" />
              {{ t('editor.topbar.addText') }}
            </button>
            <button
              v-if="!showIntro"
              type="button"
              class="dock-btn"
              @click="openFilePicker('file_picker')"
            >
              <Icon name="i-lucide-image-plus" aria-hidden="true" />
              {{ t('editor.topbar.addImage') }}
            </button>
            <AddShapeMenu side="top" @add="handleAddShapeElement($event, 'canvas_dock')">
              <button type="button" class="dock-btn">
                <Icon name="i-lucide-shapes" aria-hidden="true" />
                {{ t('editor.topbar.addShape') }}
                <Icon name="i-lucide-chevron-down" class="add-caret" aria-hidden="true" />
              </button>
            </AddShapeMenu>
          </div>

          <div v-if="hints.length > 0" class="hints">
            <p v-for="hint in hints" :key="hint.label" class="hint">
              <kbd class="ed-key">{{ hint.key }}</kbd>
              {{ hint.label }}
            </p>
          </div>
        </div>
      </section>

      <section
        v-else
        class="canvas-area is-review ed-scroll"
        :aria-label="t('editor.review.label')"
      >
        <div class="canvas-head">
          <div v-if="!isDesktopLayout" class="review-nav ed-light">
            <h1 class="sr-only">{{ reviewHeading }}</h1>
            <ReviewFormats compact />
          </div>

          <div class="page-title">
            <h2 v-if="isDesktopLayout">{{ reviewHeading }}</h2>
            <p aria-live="polite">{{ reviewFormat }}</p>
          </div>

          <div v-if="isSocialPreview" class="review-sync-pill" data-testid="social-export-pill">
            <Icon name="i-lucide-eye" class="review-sync-icon" aria-hidden="true" />
            <span>{{ t('editor.review.social.exactPreviewBadge', { aspect: socialAspect }) }}</span>
          </div>

          <div
            v-else-if="exportMode === 'print'"
            class="ed-segment is-fit review-switch"
            role="group"
            :aria-label="t('editor.review.viewLabel')"
          >
            <button
              type="button"
              class="ed-segment-item"
              :class="{ 'is-active': isSheetPreview }"
              :aria-pressed="isSheetPreview"
              :title="t('editor.review.viewSheet')"
              @click="showFolded = false"
            >
              <Icon name="i-lucide-layout-grid" aria-hidden="true" />
              <span class="view-label">{{ t('editor.review.viewSheet') }}</span>
            </button>
            <button
              type="button"
              class="ed-segment-item"
              :class="{ 'is-active': showFolded }"
              :aria-pressed="showFolded"
              :title="t('editor.review.viewReader')"
              @click="showFolded = true"
            >
              <Icon name="i-lucide-book-open" aria-hidden="true" />
              <span class="view-label">{{ t('editor.review.viewReader') }}</span>
            </button>
          </div>
        </div>

        <div class="stage" :class="reviewStageClass">
          <ZineSocialPreview
            v-if="isSocialPreview"
            :compact="!isDesktopLayout"
            @select="backToDesign"
          />
          <div v-else-if="isSheetPreview" class="sheet-wrap">
            <SheetPreview review @select="backToDesign" />
          </div>
          <ZineReaderPreview
            v-else
            :compact="!isDesktopLayout"
            :digital-layout="exportMode === 'digital' ? digitalLayout : undefined"
            @select="backToDesign"
          />
          <DropOverlay v-if="isDragActive" />
        </div>

        <PageStrip v-if="!isDesktopLayout && isSheetPreview" class="review-pages ed-light" />
        <div v-if="!isDesktopLayout" class="review-options ed-light">
          <ReviewPanel :share="reviewShare" @share="handleShareButton" />
        </div>
      </section>

      <aside
        v-if="isDesktopLayout"
        :id="`${inspectorId}-desktop`"
        class="inspector ed-light ed-scroll"
        data-text-edit-keep-open
        @pointerdown.capture="groupSliderDrag"
      >
        <ReviewPanel
          v-if="mode === 'review'"
          :download-label="downloadAction"
          :download-error="reviewError"
          :share="reviewShare"
          @share="handleShareButton"
          @download="requestDownload('review')"
        />
      </aside>

      <template v-else>
        <MobileBar
          v-if="mode === 'design'"
          :hide-photo="showIntro"
          @add-text="handleAddTextElement('mobile_bar')"
          @edit-text="pageCanvasRef?.startTextEditing($event)"
          @finish-text="pageCanvasRef?.commitTextEdit()"
          @add-image="openFilePicker('mobile_bar')"
          @add-shape="handleAddShapeElement($event, 'mobile_bar')"
          @open-settings="openMobileTools('page')"
          @open-layouts="openMobileTools('layouts')"
        />
        <PageStrip v-if="mode === 'design'" />
      </template>
    </div>

    <Drawer
      v-model:open="mobileToolsOpen"
      :keep-mounted="!isDesktopLayout && hasPendingFont"
      keep-text-open
      :title="mobileDrawerTitle"
      :description="mobileDrawerDescription"
      overlay-class="ed-drawer-overlay"
      content-class="ed-drawer ed-light"
    >
      <div :id="`${inspectorId}-mobile`" @pointerdown.capture="groupSliderDrag" />
    </Drawer>

    <!-- Move the same picker so rotating a tablet cannot cancel its pending face. -->
    <Teleport
      v-if="mode === 'design' && (isDesktopLayout || mobileToolsOpen || hasPendingFont)"
      defer
      :to="`#${inspectorId}-${isDesktopLayout ? 'desktop' : 'mobile'}`"
    >
      <ElementInspector
        :show-template-promo="showTemplatePromo"
        @layout-applied="mobileToolsOpen = false"
      />
    </Teleport>

    <ReplaceConfirmModal
      :open="isBlankExportOpen"
      :badge="t('editor.review.blank.badge')"
      :title="t('editor.review.blank.title')"
      :body="t(`editor.review.blank.${exportMode}`)"
      :cancel-label="t('editor.review.blank.cancel')"
      :confirm-label="reviewDownloadLabel"
      @cancel="isBlankExportOpen = false"
      @confirm="downloadPdf('review')"
    />

    <PdfReadyDialog
      v-model:open="isPdfReadyOpen"
      @download-again="requestDownload('pdf_ready_dialog')"
      @back-to-editor="backToDesign"
    />

    <TemplatesModal v-model:open="isTemplatesModalOpen" @select="requestTemplate" />

    <ReplaceConfirmModal
      :open="confirmPrivateSave"
      :badge="t('zines.actions.share')"
      :title="t('zines.share.saveFirst')"
      :body="t(currentUser ? 'zines.share.privateCopy' : 'zines.share.guestCopy')"
      :cancel-label="t('zines.actions.cancel')"
      :confirm-label="t(currentUser ? 'zines.share.saveAndShare' : 'editor.review.signInToShare')"
      @cancel="confirmPrivateSave = false"
      @confirm="saveForSharing"
    />

    <ShareZineModal v-model:open="isShareModalOpen" @published="surveys.published" />

    <Modal
      v-model:open="isConflictModalOpen"
      :title="t('zines.conflict.title')"
      overlay-class="ed-conflict-overlay"
      content-class="ed-conflict-card ed-light"
    >
      <div data-testid="cloud-conflict-modal">
        <h3 class="ed-conflict-title">{{ t('zines.conflict.title') }}</h3>
        <p class="ed-conflict-body">{{ t('zines.conflict.description') }}</p>
        <div class="ed-conflict-actions">
          <button type="button" class="ed-btn-outline" @click="reloadLatestCloudVersion">
            {{ t('zines.conflict.reloadLatest') }}
          </button>
          <button type="button" class="ed-btn-primary" @click="saveConflictAsCopy">
            {{ t('zines.conflict.saveAsCopy') }}
          </button>
        </div>
      </div>
    </Modal>

    <ReplaceConfirmModal
      :open="pendingLeave !== null"
      :badge="t('editor.file.leave.badge')"
      :title="t('editor.file.leave.title')"
      :body="t('editor.file.leave.risk')"
      :cancel-label="t('editor.file.leave.stay')"
      :confirm-label="t('editor.file.leave.discard')"
      :backup="downloadDraftBackup"
      :download-state="downloadState"
      :busy="isExportingFile"
      destructive
      @cancel="pendingLeave = null"
      @confirm="confirmLeave"
    />

    <ReplaceConfirmModal
      :open="confirmNew"
      :badge="t(isCloudDraft ? 'zines.saveStatus.cloud' : 'editor.starters.confirmBadge')"
      :title="t('zines.actions.newFanzine')"
      :body="t(isCloudDraft ? 'zines.local.keepCloud' : 'app.pwa.startOver')"
      :cancel-label="t('editor.file.confirmCancel')"
      :confirm-label="t(isCloudDraft ? 'zines.local.startSeparate' : 'zines.local.start')"
      :waiting-for-save="isCloudDraft && hasUnsavedCloudChanges"
      :destructive="!isCloudDraft"
      :backup="downloadDraftBackup"
      :busy="isExportingFile"
      :download-state="isCloudDraft ? undefined : downloadState"
      @cancel="confirmNew = false"
      @confirm="startNewFanzine"
    />

    <ReplaceConfirmModal
      :open="Boolean(replacement)"
      :badge="t('editor.file.replacement.action')"
      :title="
        rejected
          ? t('editor.file.replacement.rejected')
          : t('editor.file.replacement.title', { title: zineTitle.trim() || t('zines.untitled') })
      "
      :body="replacementMessage"
      :cancel-label="
        t(replacementError === 'unknown' ? 'editor.ready.close' : 'editor.file.confirmCancel')
      "
      :confirm-label="replacementAction"
      :confirm-disabled="isOffline && !rejected"
      :preview-url="replacement?.file.previewUrl"
      :backup="replacementError ? undefined : downloadDraftBackup"
      :busy="isExportingFile || isLeaving || isReplacing"
      :waiting-for-save="hasUnsavedCloudChanges"
      :destructive="!replacementError"
      @cancel="cancelReplacement"
      @confirm="confirmReplacement"
    />

    <ReplaceConfirmModal
      :open="Boolean(pendingProject)"
      :badge="t(hasUnsavedChanges ? 'editor.file.leave.badge' : 'editor.file.confirmBadge')"
      v-bind="projectDialog"
      :cancel-label="t(importingCopy ? 'editor.file.stopWaiting' : 'editor.file.confirmCancel')"
      :preview-url="pendingFile?.previewUrl"
      :preview-alt="pendingFile?.displayName"
      :backup="
        !importError && !importingCopy && hasUnsavedChanges ? downloadDraftBackup : undefined
      "
      :download-state="importError || importingCopy ? undefined : downloadState"
      :destructive="!importError && hasUnsavedChanges"
      :waiting-for-save="Boolean(importingCopy)"
      :busy="isImportingFile || isExportingFile || isLeaving"
      @cancel="cancelProjectSwitch"
      @retry="pendingProject && openProject(pendingProject)"
      @confirm="confirmProjectSwitch"
    />
  </div>
</template>

<style scoped>
.save-hint {
  max-width: 17rem;
  padding: 8px 10px;
  border-top: 1px solid var(--mc-line);
  color: var(--mc-muted);
  font-size: 13px;
  line-height: 1.4;
}

.is-desktop .ed-topbar {
  height: auto;
  min-height: 56px;
  flex-wrap: wrap;
  row-gap: 6px;
  padding-block: 8px;
}

.is-desktop .topbar-left {
  flex: auto;
}

.is-desktop .topbar-right {
  flex-wrap: wrap;
  justify-content: flex-end;
  max-width: 100%;
  margin-left: auto;
}

.topbar-left {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 10px;
}

.ed-title {
  flex: auto;
  width: 15rem;
  max-width: 32rem;
  height: 30px;
  cursor: text;
}

.ed-title .iconify {
  width: 14px;
  height: 14px;
}

.ed-title input {
  font-size: 13px;
  font-weight: 600;
  text-align: start;
}

.ed-title input:not(:focus) {
  text-overflow: ellipsis;
}

.ed-title input:focus {
  outline: none;
}

.ed-title:hover {
  background: var(--mc-surface);
}

.ed-title:focus-within {
  outline: 2px solid var(--ed-focus);
  outline-offset: 2px;
}

.is-share-live {
  border-color: var(--mc-mat);
  color: var(--mc-mat);
}

.ed-conflict-title {
  margin: 0 0 8px;
  font-family: var(--mc-font-display);
  font-size: 19px;
}

.ed-conflict-body {
  margin: 0 0 18px;
  color: var(--mc-muted);
  font-size: 14px;
  line-height: 1.5;
}

.ed-conflict-actions button {
  max-width: 100%;
  height: auto;
  min-height: 36px;
  white-space: normal;
}

.ed-conflict-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 10px;
}

/* Top bar */

.topbar-right {
  display: flex;
  flex: none;
  align-items: center;
  gap: 12px;
}

.is-mobile.is-design .ed-topbar {
  gap: 4px;
  padding-inline: 6px;
}

.is-mobile.is-design .topbar-right {
  gap: 4px;
}

.is-mobile.is-design :deep(.ed-brand-mark),
.history-btn,
.mobile-save {
  width: 44px;
  height: 44px;
  justify-content: center;
  padding: 0;
}

.history-btn {
  display: grid;
  flex: none;
  place-items: center;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: var(--mc-ink);
}

.is-desktop .history-btn {
  width: 34px;
  height: 34px;
}

.history-btn:hover:enabled {
  background: var(--mc-surface);
}

.history-btn:disabled {
  opacity: 0.4;
}

.history-btn .iconify,
.mobile-save .iconify {
  width: 19px;
  height: 19px;
}

.redo {
  transform: scaleX(-1);
}

.is-mobile.is-design .ed-btn-primary {
  height: 44px;
}

@media (max-width: 539.98px) {
  .is-mobile.is-design :deep(.ed-brand-text) {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }

  .is-mobile.is-design .topbar-right {
    flex: 1;
    justify-content: space-between;
  }
}

@media (max-width: 429.98px) {
  .is-mobile.is-design .ed-btn-primary .iconify {
    display: none;
  }
}

@media (max-width: 389.98px) {
  .mobile-save {
    flex-direction: column;
    gap: 2px;
    width: auto;
    min-width: 44px;
    padding-inline: 5px;
    font-size: 11px;
  }
}

@media (max-width: 359.98px) {
  .is-mobile.is-design .ed-btn-primary {
    padding-inline: 8px;
  }

  .mobile-save span {
    display: none;
  }

  .mobile-save {
    width: 44px;
  }
}

@media (min-width: 390px) {
  .mobile-save {
    width: auto;
    padding-inline: 6px;
  }
}

.menu-caret {
  width: 13px;
  height: 13px;
  margin-left: -2px;
  color: var(--mc-muted);
}

@media (max-width: 1279.98px) {
  .topbar-right {
    gap: 8px;
  }
}

.progress {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--mc-muted);
  font-family: var(--mc-font-mono);
  font-size: 12px;
  line-height: 16px;
  white-space: nowrap;
}

.ticks {
  display: flex;
  gap: 3px;
}

@media (max-width: 1279.98px) {
  .ticks {
    display: none;
  }
}

.tick {
  width: 6px;
  height: 10px;
  border-radius: 1px;
  background: var(--mc-line);
  transition: background 180ms ease;
}

.tick.is-on {
  background: var(--mc-ink);
}

.lang {
  color: var(--mc-muted);
  font-family: var(--mc-font-mono);
  font-size: 12px;
  font-weight: 600;
  line-height: 16px;
  text-underline-offset: 4px;
  transition: color 160ms ease;
}

.lang:hover {
  color: var(--mc-ink);
  text-decoration: underline;
}

/* The previewGuides toggle lives in the canvas header on desktop. Tablets keep
   it in the top bar, where it was before; phones never had it. */
.guides-tablet {
  display: none;
  min-height: 44px;
}

@media (min-width: 768px) {
  .guides-tablet {
    display: inline-flex;
  }
}

/* Body */

.body {
  display: flex;
  min-height: 0;
  flex: 1;
}

.is-mobile .body {
  flex-direction: column;
}

/* Preserve access to the page and tools when browser chrome reduces the height. */
.is-mobile.is-design .body {
  overflow-y: auto;
}

.is-mobile.is-design .canvas-area {
  min-height: 260px;
}

/* Keep the tools and thumbnails beside the page on short landscape screens. */
@media (min-width: 480px) and (max-height: 560px) and (orientation: landscape) {
  .is-mobile.is-design .body {
    display: grid;
    grid-template-columns: minmax(0, 1fr) min(46%, 380px);
    grid-template-rows: minmax(0, 1fr) auto;
  }

  .is-mobile.is-design .canvas-area {
    grid-row: span 2;
  }
}

.pages-col {
  flex: none;
  width: 248px;
}

.inspector {
  flex: none;
  width: 320px;
  padding: 20px;
  overflow-y: auto;
  border-left: 1px solid var(--mc-line);
}

.is-review .inspector {
  display: flex;
  flex-direction: column;
}

.canvas-area {
  --ed-focus: var(--mc-mat-text);
  display: flex;
  min-width: 0;
  min-height: 0;
  flex: 1;
  flex-direction: column;
  background-color: var(--mc-mat);
  background-image:
    linear-gradient(to right, rgb(78 127 112 / 18%) 1px, transparent 1px),
    linear-gradient(to bottom, rgb(78 127 112 / 18%) 1px, transparent 1px);
  background-size: 48px 48px;
  color: var(--mc-mat-text);
  container-type: inline-size;
}

.canvas-area :deep(.ed-segment) {
  border-color: var(--mc-mat-line);
  background: rgb(19 43 37 / 44%);
}

.canvas-area :deep(.ed-segment-item) {
  color: var(--mc-mat-muted);
}

.canvas-area :deep(.ed-segment-item:hover:not(:disabled):not(.is-active)) {
  color: var(--mc-mat-text);
}

.canvas-area :deep(.ed-segment-item.is-active) {
  background: var(--mc-bg);
  color: var(--mc-ink);
  box-shadow: 0 1px 2px rgb(7 18 15 / 24%);
}

.view-controls :deep(.ed-toggle) {
  --toggle-off: rgb(234 241 237 / 24%);
  color: var(--mc-mat-text);
}

.canvas-head {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  height: 64px;
  padding: 0 24px;
}

.is-review .canvas-head {
  min-height: 62px;
  height: auto;
  padding-block: 10px;
}

.is-review .page-title :is(h2, p) {
  white-space: normal;
}

.page-nav {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 12px;
}

.nav-arrow {
  display: grid;
  flex: none;
  width: 34px;
  height: 34px;
  place-items: center;
  border: 1px solid var(--mc-mat-line);
  border-radius: 4px;
  background: rgb(19 43 37 / 32%);
  color: var(--mc-mat-text);
  transition:
    border-color 160ms ease,
    background 160ms ease;
}

.nav-arrow:hover:not(:disabled) {
  border-color: var(--mc-mat-text);
  background: rgb(234 241 237 / 10%);
}

.nav-arrow:disabled {
  opacity: 0.38;
}

.nav-arrow .iconify {
  width: 16px;
  height: 16px;
}

.page-title {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 2px;
}

.page-title h2 {
  margin: 0;
  overflow: hidden;
  color: var(--mc-mat-text);
  font-family: var(--mc-font-display);
  font-size: 15px;
  font-weight: 700;
  line-height: 19px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.page-title p {
  margin: 0;
  overflow: hidden;
  color: var(--mc-mat-muted);
  font-family: var(--mc-font-mono);
  font-size: 11.5px;
  line-height: 15px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.view-controls {
  display: flex;
  flex: none;
  align-items: center;
  gap: 16px;
}

.ed-segment.is-fit .ed-segment-item {
  flex: none;
  padding: 7px 10px;
}

/* Small laptops: the view switch keeps its icons and drops the words. */
@container (max-width: 620px) {
  .view-controls .view-label {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  .ed-segment.is-fit .ed-segment-item {
    padding: 8px 10px;
  }
}

.stage {
  position: relative;
  min-height: 0;
  flex: 1;
}

.canvas-footer {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: center;
  gap: 16px;
  height: 64px;
  padding: 0 24px 10px;
}

.canvas-footer.has-selection {
  justify-content: space-between;
}

.canvas-footer.is-hidden {
  visibility: hidden;
}

@container (max-width: 580px) {
  .canvas-footer.has-selection {
    justify-content: center;
  }

  .canvas-footer.has-selection .hints {
    display: none;
  }
}

.canvas-dock {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 4px;
  padding: 5px;
  border: 1px solid var(--mc-line);
  border-radius: 10px;
  background: var(--mc-bg);
  box-shadow:
    0 12px 28px rgb(7 18 15 / 26%),
    0 2px 6px rgb(7 18 15 / 14%);
}

.dock-btn {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 34px;
  padding: 0 12px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--mc-ink);
  font-size: 13px;
  font-weight: 600;
  line-height: 1;
  transition: background 140ms ease;
}

.dock-btn:hover {
  background: var(--mc-surface);
}

.dock-btn .iconify {
  width: 15px;
  height: 15px;
}

.dock-btn .add-caret {
  width: 13px;
  height: 13px;
  margin-left: -3px;
  color: var(--mc-muted);
}

.hints {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: center;
  gap: 18px;
}

.hint {
  display: flex;
  align-items: center;
  gap: 7px;
  margin: 0;
  color: var(--mc-mat-muted);
  font-size: 12px;
  line-height: 16px;
  white-space: nowrap;
}

/* Review: the sheet, large */

.stage.is-sheet {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
}

.stage.is-reader {
  display: flex;
  align-items: stretch;
  justify-content: center;
  padding: 8px 24px 16px;
}

.stage.is-social {
  display: flex;
  align-items: stretch;
  justify-content: center;
  padding: 8px 24px 18px;
}

.review-switch {
  flex: none;
}

.review-sync-pill {
  display: inline-flex;
  flex: none;
  max-width: 100%;
  align-items: center;
  gap: 7px;
  padding: 6px 12px;
  border: 1px solid var(--mc-mat-line);
  border-radius: 999px;
  background: rgb(19 43 37 / 48%);
  color: var(--mc-mat-text);
  font-family: var(--mc-font-mono);
  font-size: 11.5px;
  line-height: 15px;
  white-space: nowrap;
}

.review-sync-pill span {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}

.review-sync-icon {
  flex: none;
  width: 14px;
  height: 14px;
  color: var(--mc-accent-on-mat);
}

/* As wide as the column allows, without growing taller than the space under the headers. */
.sheet-wrap {
  width: min(100%, (100dvh - 178px) * 297 / 210);
}

/* Mobile */

.page-head {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: space-between;
  height: 44px;
  padding: 0 12px;
}

.page-head .nav-arrow {
  width: 36px;
  height: 36px;
  border: 0;
}

.page-head .nav-arrow .iconify {
  width: 20px;
  height: 20px;
}

.page-head .page-title {
  flex-direction: row;
  align-items: center;
  gap: 8px;
}

.page-head .page-title h2 {
  font-size: 15px;
  line-height: 19px;
}

.is-mobile.is-review .topbar-right {
  max-width: 64%;
  gap: 4px;
}

@media (max-width: 539.98px) {
  .is-mobile.is-review .ed-topbar {
    padding-inline: 6px;
    gap: 4px;
  }

  .is-mobile.is-review .mobile-save {
    width: 44px;
    padding: 0;
  }

  .is-mobile.is-review .mobile-save span,
  .review-download .iconify {
    display: none;
  }
}

.mobile-export-error {
  margin: 0 12px 8px;
}

.review-download {
  flex: 1 1 auto;
  min-width: 0;
  height: auto;
  min-height: 40px;
  padding: 5px 10px;
  font-size: 13px;
  line-height: 16px;
  white-space: normal;
  text-wrap: balance;
}

.is-mobile .canvas-area.is-review {
  overflow-y: auto;
}

.is-mobile .canvas-area.is-review .canvas-head {
  min-height: 0;
  flex-direction: column;
  align-items: stretch;
  gap: 8px;
  padding: 0 12px 10px;
}

.is-mobile .canvas-area.is-review .review-switch {
  width: 100%;
}

.is-mobile .canvas-area.is-review .review-sync-pill {
  align-self: flex-start;
  white-space: normal;
}

.is-mobile .canvas-area.is-review .review-switch .ed-segment-item {
  flex: 1 1 0;
}

.is-mobile .stage.is-sheet {
  flex: none;
  padding: 0 20px 26px 12px;
}

.is-mobile .stage.is-reader,
.is-mobile .stage.is-social {
  flex: none;
  padding: 4px 12px 20px;
}

.is-mobile .sheet-wrap {
  width: 100%;
}

.review-nav {
  margin-inline: -12px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--mc-line);
}

.review-back {
  display: inline-flex;
  min-height: 44px;
  text-align: left;
  align-items: center;
  gap: 6px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--mc-ink);
  font-size: 13.5px;
  font-weight: 600;
  line-height: 18px;
}

.review-back:hover {
  text-decoration: underline;
}

.review-back .iconify {
  flex: none;
  width: 16px;
  height: 16px;
}

.review-options {
  flex: none;
  padding: 20px 12px 24px;
  border-top: 1px solid var(--mc-line);
}

@media (min-width: 568px) and (max-height: 560px) and (orientation: landscape) {
  .is-mobile .canvas-area.is-review {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    grid-auto-rows: max-content;
    align-items: start;
  }

  .is-mobile .canvas-area.is-review .stage {
    padding-top: 12px;
  }

  .is-mobile .review-pages,
  .is-mobile .review-options {
    grid-column: 1 / -1;
  }

  /* Keep the eight page targets on their own row in the half-width preview. */
  .is-mobile .stage.is-reader :deep(.is-pages .reader-controls) {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    justify-items: center;
  }

  .is-mobile .stage.is-reader :deep(.is-pages .reader-steps) {
    grid-area: 2 / 1 / auto / -1;
    width: 100%;
  }

  .is-mobile .canvas-area.is-review .stage :deep(.ed-segment-item) {
    padding-inline: 2px;
    font-size: 11px;
    white-space: normal;
  }

  .is-mobile .sheet-wrap {
    max-width: max(240px, (100dvh - 116px) * 297 / 210);
  }
}
</style>

<style>
/* The drawer is teleported to <body>, outside the editor shell and this component's scope. */
.ed-drawer-overlay {
  background: rgb(14 31 26 / 72%);
  backdrop-filter: blur(3px);
}

.ed-drawer {
  border-top: 1px solid var(--mc-line);
  border-radius: 12px 12px 0 0;
  box-shadow: 0 -16px 40px rgb(7 18 15 / 26%);
  font-family: var(--mc-font-ui);
  font-size: 13px;
  line-height: 1.25;
}

.ed-conflict-overlay {
  background: rgb(11 10 9 / 58%);
}

.ed-conflict-card {
  width: min(440px, 100%);
  max-height: calc(100dvh - 32px);
  overflow: auto;
  padding: 20px;
  border: 1px solid var(--mc-line);
  border-radius: 8px;
  background: var(--mc-bg);
  color: var(--mc-ink);
  box-shadow: 0 24px 56px rgb(8 20 16 / 34%);
}
</style>
