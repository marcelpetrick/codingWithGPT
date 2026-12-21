import { usePage } from '@inertiajs/vue3'
import { useI18n } from '~/composables/use_i18n'
import { PAGE_IDS, type PageId, type ZineSnapshot } from '~/types/zine'
import {
  cleanAnalyticsProperties,
  hasPostHogConfig,
  normalizeAnalyticsException,
  withPostHog,
  type ZineAnalyticsProperties,
} from '~/utils/zine_analytics_client'

export type ZineAnalyticsEvent =
  | 'zine_intro_viewed'
  | 'zine_intro_choice'
  | 'zine_first_edit'
  | 'zine_second_page_edited'
  | 'zine_cloud_save_requested'
  | 'zine_cloud_save_succeeded'
  | 'zine_cloud_save_failed'
  | 'sign_in_started'
  | 'zine_share_opened'
  | 'zine_share_link_copied'
  | 'zine_reader_opened'
  | 'zine_reader_completed'
  | 'zine_reader_pdf_downloaded'
  | 'zine_reader_file_downloaded'
  | 'zine_reader_create_clicked'
  | 'zine_remix_started'
  | 'zine_remix_completed'
  | 'zine_created_from_reader'
  | 'quota_reached'
  | 'upgrade_prompt_viewed'
  | 'upgrade_clicked'
  | 'pro_page_viewed'
  | 'pro_plan_selected'
  | 'zine_editor_opened'
  | 'zine_page_selected'
  | 'zine_text_element_added'
  | 'zine_shape_element_added'
  | 'zine_page_layout_added'
  | 'zine_page_layout_removed'
  | 'zine_template_applied'
  | 'zine_images_uploaded'
  | 'zine_element_deleted'
  | 'zine_pdf_export_started'
  | 'zine_pdf_export_succeeded'
  | 'zine_pdf_export_failed'
  | 'zine_file_exported'
  | 'zine_file_export_failed'
  | 'zine_file_imported'
  | 'zine_file_import_failed'
  | 'zine_reset_confirmed'

export function useZineAnalytics(
  surface: 'zine_editor' | 'reader' | 'zines' | 'pro' | 'auth' = 'zine_editor'
) {
  const page = usePage()
  const { locale } = useI18n()

  function sharedProperties(properties: ZineAnalyticsProperties = {}) {
    return cleanAnalyticsProperties({
      app: 'fanzines',
      surface,
      signed_in: Boolean(page.props.user),
      route_path: surface === 'reader' ? undefined : page.url.split('?')[0],
      locale: locale.value,
      page_id: properties.page_id as PageId | undefined,
      ...properties,
    })
  }

  function trackZineEvent(event: ZineAnalyticsEvent, properties: ZineAnalyticsProperties = {}) {
    if (!hasPostHogConfig()) return
    const payload = sharedProperties(properties)
    withPostHog((client) => {
      client.capture(event, payload)
    })
  }

  function trackZineException(error: unknown, properties: ZineAnalyticsProperties = {}) {
    if (!hasPostHogConfig()) return
    const normalized = normalizeAnalyticsException(error)
    const payload = sharedProperties(properties)
    withPostHog((client) => {
      client.captureException(normalized, payload)
    })
  }

  return {
    trackZineEvent,
    trackZineException,
  }
}

// Compare existing history snapshots locally. Font loading can resize text without an edit.
function pageContent(snapshot: ZineSnapshot, pageId: PageId) {
  return JSON.stringify(
    snapshot.pageElementIds[pageId].map((id) => {
      const element = snapshot.elements[id]
      return element?.type === 'text' ? { ...element, height: undefined } : element
    })
  )
}

export function useEditorMilestones(onFirstEdit: () => void) {
  const { trackZineEvent } = useZineAnalytics()
  let origin: string | undefined
  let openedAt = 0
  const edited = new Set<PageId>()

  function open(source: string) {
    edited.clear()
    origin = source
    openedAt = performance.now()
  }

  function edit(before: ZineSnapshot | undefined, after: ZineSnapshot) {
    // Replacing a document starts a new undo history, but the editor is still open.
    if (!origin || !before || edited.size >= 2 || !hasPostHogConfig()) return

    for (const pageId of PAGE_IDS) {
      if (edited.has(pageId)) continue
      // Applying the current paper to all pages does not mean the creator edited each one.
      const previous = before.pageStyles[pageId]
      const current = after.pageStyles[pageId]
      const styled =
        pageId === after.selectedPageId &&
        (previous.texture !== current.texture ||
          previous.backgroundColor.toLowerCase() !== current.backgroundColor.toLowerCase())
      if (!styled && pageContent(before, pageId) === pageContent(after, pageId)) continue
      edited.add(pageId)
      const properties = {
        origin,
        page_id: pageId,
        elapsed_ms: Math.round(performance.now() - openedAt),
      }
      if (edited.size === 2) {
        trackZineEvent('zine_second_page_edited', properties)
        return
      }
      onFirstEdit()
      trackZineEvent('zine_first_edit', properties)
      if (origin === 'reader' || origin === 'remix') {
        trackZineEvent('zine_created_from_reader', properties)
      }
    }
  }

  return { open, edit }
}
