export type PdfImagePlacement = {
  width: number
  height: number
  sample: (xFraction: number, yFraction: number) => string
  name: string
  xPt: number
  yPt: number
  widthPt: number
  heightPt: number
  centerHex: string
}

export type PdfPageInfo = {
  widthPt: number
  heightPt: number
  orientation: 'portrait' | 'landscape'
  images: PdfImagePlacement[]
}

export type PdfDocumentInfo = {
  pageCount: number
  pages: PdfPageInfo[]
}

export type PdfObject = {
  id: number
  dict: string
  stream: Buffer | null
}

export type DecodedPngImage = {
  width: number
  height: number
  channels: number
  pixels: Uint8Array
}

export type ZipPngEntryInfo = {
  name: string
  width: number
  height: number
  size: number
  crcValid: boolean
  samplePixel: (x: number, y: number) => string
}

export type ZipPngArchiveInfo = {
  entryCount: number
  entries: ZipPngEntryInfo[]
}

export type FakePostHogContext = {
  distinctId?: string
  sessionId?: string
  options?: { process_person_profile?: boolean }
}

export type CapturedPostHogEvent = {
  distinctId?: string
  event: string
  properties?: Record<string, unknown>
  options?: { process_person_profile?: boolean }
  context?: FakePostHogContext
}

export type CapturedPostHogException = {
  error: unknown
  distinctId?: string
  properties?: Record<string, unknown>
  options?: { process_person_profile?: boolean }
  context?: FakePostHogContext
}

export type InspectedFanzineArchive = {
  manifest: {
    containerVersion: number
    schemaVersion: number
    type: string
    entry: string
    preview: string | null
    title: string
    format: string
    paperSize: string
    pageCount: number
    elementCount: number
    assetCount: number
  }
  document: {
    schemaVersion: number
    format: string
    paperSize: string
    print: { guides: boolean; safeMargins: boolean }
    pages: Array<{
      id: string
      style: { backgroundColor: string; texture: string }
      elements: Array<Record<string, unknown>>
    }>
    assets: Record<string, { id: string; path: string; mimeType: string; bytes: number }>
  }
  assetPaths: string[]
  previewPath: string | null
  allCrcsValid: boolean
  allHashesValid: boolean
}

export type UserPlanTestProp = {
  plan: 'free' | 'pro'
  isPro: boolean
  billingKind: 'annual' | 'lifetime' | null
  status: 'active' | 'canceled' | 'expired'
  cancelAtPeriodEnd: boolean
  currentPeriodEnd: { raw: string | null; formatted: string } | null
  maxBytes: { raw: number; formatted: string }
  canManageBilling: boolean
}

export type ZinesIndexTestProps = {
  zines?: {
    data: Array<{ id: number; title: string }>
  }
  quota: {
    usedZines: { raw: number; formatted: string }
    usedBytes: { raw: number; formatted: string }
  }
  plan?: UserPlanTestProp
}

export type ProPageTestProps = {
  locale: string
  translations: Record<string, string>
  plan: UserPlanTestProp | null
}

export type SupportPageTestProps = {
  locale: string
  translations: Record<string, string>
  initialTopic: string | null
  source: string | null
}

export type CapturedSupportTicket = {
  id: string
  email: Record<string, unknown>
  notes: string[]
}

export type InterceptPosthogSupportOptions = {
  composeStatus?: number
  noteStatus?: number
  invalidTicket?: boolean
  invalidNote?: boolean
  failNetwork?: boolean
}

export type PublishedZineReaderTestProps = {
  publication: Record<string, unknown> & {
    publicId: string
    title: string
  }
  hideBranding: boolean
} & Record<string, unknown>
