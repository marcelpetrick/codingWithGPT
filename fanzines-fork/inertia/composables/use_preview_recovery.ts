import { onBeforeUnmount } from 'vue'
import { useI18n } from '~/composables/use_i18n'
import { restoreDocumentFonts } from '~/composables/use_zine_store'
import { useZineToast } from '~/composables/use_zine_toast'
import { BundledFontError } from '~/utils/zine_fonts'

// One missing face can block the sheet and several page thumbnails at once.
const retries = new Map<() => void, string>()
let notice: number | undefined

export function usePreviewRecovery(retry: () => void) {
  const toast = useZineToast()
  const { t } = useI18n()

  function refreshNotice() {
    const font = [...new Set(retries.values())].join(', ')
    if (!font) {
      if (notice) toast.remove(notice)
      return
    }
    const title = t('editor.export.fontFailed', { font })
    const current = toast.toasts.value.find((item) => item.id === notice)
    if (current) {
      current.title = title
      return
    }
    notice = toast.add({
      color: 'error',
      duration: 0,
      title,
      actions: [
        {
          label: t('editor.export.retryPreview'),
          onClick() {
            restoreDocumentFonts()
            for (const render of retries.keys()) render()
          },
        },
      ],
      onDismiss() {
        notice = undefined
      },
    }).id
  }

  function clearFailure() {
    if (!retries.delete(retry) || !notice) return
    refreshNotice()
  }

  function reportFailure(error: unknown) {
    if (!(error instanceof BundledFontError)) {
      clearFailure()
      return false
    }
    retries.set(retry, error.label)
    refreshNotice()
    return true
  }

  onBeforeUnmount(clearFailure)
  return { clearFailure, reportFailure }
}
