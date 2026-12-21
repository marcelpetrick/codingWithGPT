import type { HttpContext } from '@adonisjs/core/http'
import posthogConfig from '#config/posthog'
import User from '#models/user'
import Zine from '#models/zine'
import ZineAsset from '#models/zine_asset'
import AdminOverviewTransformer from '#transformers/admin_overview_transformer'
import GuestActivityTransformer from '#transformers/guest_activity_transformer'
import { guestActivityValidator } from '#validators/guest_activity'

export default class AdminController {
  async index({ inertia, response }: HttpContext) {
    response.header('X-Robots-Tag', 'noindex, nofollow')
    response.header('Cache-Control', 'private, no-store')
    inertia.encryptHistory()

    const { uiHost, projectId, endpointApiKey } = posthogConfig
    const key = endpointApiKey?.release().trim()
    return inertia.render('admin/index', {
      // Only admin.access can request this aggregate, including on deferred reloads.
      guestActivity:
        key && uiHost.startsWith('https://') && /^[1-9]\d*$/.test(projectId)
          ? inertia.defer(
              async () => {
                const endpoint = `${uiHost}/api/projects/${projectId}/endpoints/guest_editor_activity_7d/run`
                const result = await fetch(endpoint, {
                  method: 'POST',
                  headers: { 'Authorization': `Bearer ${key}`, 'Content-Type': 'application/json' },
                  body: JSON.stringify({ refresh: 'cache' }),
                  redirect: 'error',
                  signal: AbortSignal.timeout(5000),
                })
                if (!result.ok)
                  throw new Error(`PostHog guest activity returned HTTP ${result.status}`)
                // A direct .validate() here would make Tuyau require PostHog fields on GET /admin.
                const [error, activity] = await guestActivityValidator.tryValidate(
                  await result.json()
                )
                if (error) throw error
                return GuestActivityTransformer.transform(activity)
              },
              { rescue: true }
            )
          : null,
      stats: async () => {
        // Global counts for admin.access only.
        const [users, statuses, storage] = await Promise.all([
          User.query().count('* as total').firstOrFail(),
          Zine.adminPublicationCounts(),
          ZineAsset.adminImageTotals(),
        ])
        return AdminOverviewTransformer.transform({
          users: Number(users.$extras.total),
          statuses,
          ...storage,
        })
      },
    })
  }
}
