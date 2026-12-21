import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import billingConfig from '#config/billing'
import type User from '#models/user'
import UserEntitlement from '#models/user_entitlement'
import { BillingKind } from '#values/billing_kind'
import { EntitlementStatus } from '#values/entitlement_status'
import { UserPlan } from '#values/user_plan'
import { createSampleZineDocument } from '#tests/helpers/zine_fixtures'

const MAX_REALISTIC_ASSET_BYTES = 10 * 1024 * 1024

// Pricing assertions stay deterministic when the live catalog changes.
export function useTestProPricing() {
  const original = billingConfig.pricingFile
  billingConfig.pricingFile = new URL('../fixtures/pro_pricing.json', import.meta.url)
  return () => {
    billingConfig.pricingFile = original
  }
}

export async function grantProAnnual(
  user: User,
  options: { currentPeriodEnd?: DateTime } = {}
): Promise<UserEntitlement> {
  return UserEntitlement.create({
    userId: user.id,
    plan: UserPlan.PRO,
    billingKind: BillingKind.ANNUAL,
    status: EntitlementStatus.ACTIVE,
    provider: 'polar',
    currentPeriodEnd: options.currentPeriodEnd ?? DateTime.now().plus({ days: 30 }),
    cancelAtPeriodEnd: false,
  })
}

export async function grantProLifetime(user: User): Promise<UserEntitlement> {
  return UserEntitlement.create({
    userId: user.id,
    plan: UserPlan.PRO,
    billingKind: BillingKind.LIFETIME,
    status: EntitlementStatus.ACTIVE,
    provider: 'polar',
    currentPeriodEnd: null,
    cancelAtPeriodEnd: false,
  })
}

export const formerFanzineLimits = [
  { plan: 'Free', count: 10, grant: null },
  { plan: 'Pro Annual', count: 200, grant: grantProAnnual },
  { plan: 'Pro Lifetime', count: 200, grant: grantProLifetime },
]

export async function grantCanceledAnnualInGracePeriod(
  user: User,
  options: { currentPeriodEnd?: DateTime } = {}
): Promise<UserEntitlement> {
  return UserEntitlement.create({
    userId: user.id,
    plan: UserPlan.PRO,
    billingKind: BillingKind.ANNUAL,
    status: EntitlementStatus.CANCELED,
    provider: 'polar',
    currentPeriodEnd: options.currentPeriodEnd ?? DateTime.now().plus({ days: 14 }),
    cancelAtPeriodEnd: true,
  })
}

export async function grantLapsedProAnnual(
  user: User,
  options: { currentPeriodEnd?: DateTime } = {}
): Promise<UserEntitlement> {
  return UserEntitlement.create({
    userId: user.id,
    plan: UserPlan.PRO,
    billingKind: BillingKind.ANNUAL,
    status: EntitlementStatus.CANCELED,
    provider: 'polar',
    currentPeriodEnd: options.currentPeriodEnd ?? DateTime.now().minus({ days: 1 }),
    cancelAtPeriodEnd: true,
  })
}

export async function grantManualCompPro(user: User): Promise<UserEntitlement> {
  return UserEntitlement.create({
    userId: user.id,
    plan: UserPlan.PRO,
    billingKind: BillingKind.LIFETIME,
    status: EntitlementStatus.ACTIVE,
    provider: 'manual',
    currentPeriodEnd: null,
    cancelAtPeriodEnd: false,
  })
}

export async function seedDraftZinesForUser(
  user: User,
  count: number,
  prefix = 'Seeded Zine'
): Promise<void> {
  // Match Lucid’s timestamp precision so a copy made in the same second sorts first by ID.
  const nowSql = DateTime.now().toFormat(db.connection().dialect.dateTimeFormat)
  const baseDoc = createSampleZineDocument({ title: prefix })
  const rows = Array.from({ length: count }, (_, index) => {
    const title = `${prefix} #${index + 1}`
    return {
      user_id: user.id,
      title,
      locale: 'en',
      schema_version: baseDoc.schemaVersion,
      format: baseDoc.format,
      paper_size: baseDoc.paperSize,
      document: JSON.stringify({
        ...baseDoc,
        metadata: { ...baseDoc.metadata, title },
      }),
      element_count: 1,
      filled_page_count: 1,
      version: 1,
      created_at: nowSql,
      updated_at: nowSql,
    }
  })

  await db.table('zines').multiInsert(rows)
}

export async function seedAssetsSummingToBytes(user: User, totalBytes: number): Promise<void> {
  const chunkCount = Math.ceil(totalBytes / MAX_REALISTIC_ASSET_BYTES)
  if (chunkCount <= 0) {
    return
  }

  const nowSql = DateTime.now().toSQL()!
  const rows = Array.from({ length: chunkCount }, (_, index) => {
    const remaining = totalBytes - index * MAX_REALISTIC_ASSET_BYTES
    const chunk = Math.min(remaining, MAX_REALISTIC_ASSET_BYTES)
    const sha256 = `${user.id.toString(16).padStart(8, '0')}${index.toString(16).padStart(56, '0')}`
    return {
      user_id: user.id,
      sha256,
      storage_key: `zine-assets/${user.id}/${sha256}.png`,
      mime_type: 'image/png',
      bytes: chunk,
      natural_width: 1000,
      natural_height: 1000,
      created_at: nowSql,
    }
  })

  await db.table('zine_assets').multiInsert(rows)
}

export function extractInertiaPageFromHtml<TProps = Record<string, unknown>>(
  html: string
): {
  component: string
  props: TProps
  encryptHistory?: boolean
  flash?: { success?: string; error?: string }
} {
  const scriptMatch = html.match(/<script[^>]*data-page="app"[^>]*>([\s\S]*?)<\/script>/)
  if (scriptMatch) {
    return JSON.parse(scriptMatch[1]) as {
      component: string
      props: TProps
      encryptHistory?: boolean
      flash?: { success?: string; error?: string }
    }
  }

  const attrMatch = html.match(/data-page="([^"]+)"/)
  if (!attrMatch) {
    throw new Error('Could not find Inertia page payload in HTML response')
  }

  const decoded = attrMatch[1]
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .replaceAll('&amp;', '&')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')

  return JSON.parse(decoded) as {
    component: string
    props: TProps
    encryptHistory?: boolean
    flash?: { success?: string; error?: string }
  }
}
