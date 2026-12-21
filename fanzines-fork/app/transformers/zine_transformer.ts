import { urlFor } from '@adonisjs/core/services/url_builder'
import UserTransformer from '#transformers/user_transformer'
import { ZinePublicationStatusSlug } from '#values/zine_publication_status'
import { inject } from '@adonisjs/core'
import string from '@adonisjs/core/helpers/string'
import { HttpContext } from '@adonisjs/core/http'
import { BaseTransformer } from '@adonisjs/core/transformers'
import type Zine from '#models/zine'
import ZineImage from '#fanzine/zine_image'
import FanzineDocument from '#fanzine/fanzine_document'
import ZinePublicationTransformer from '#transformers/zine_publication_transformer'

export default class ZineTransformer extends BaseTransformer<Zine> {
  constructor(
    resource: Zine,
    private readonly signedAssetUrls: Record<string, string> = {},
    private readonly created?: boolean
  ) {
    super(resource)
  }

  #coverUrl() {
    if (!this.resource.coverKey) return null
    const { id, version } = this.resource
    return urlFor('zine_covers.show', { id }, { qs: { v: version } })
  }

  #displayTitle(i18n: HttpContext['i18n']) {
    return this.resource.title.trim() || i18n.t('zines.untitled')
  }

  #updatedAt(i18n: HttpContext['i18n']) {
    return {
      raw: this.resource.updatedAt.toISO(),
      formatted: i18n.formatDate(this.resource.updatedAt, {
        dateStyle: 'medium',
        timeStyle: 'short',
      }),
    }
  }

  #assetUrls(route: 'zine_draft_assets.show' | 'admin_zine_assets.show') {
    return Object.fromEntries(
      FanzineDocument.storedAssetIds(this.resource.document).map((sha256) => [
        sha256,
        urlFor(route, { zine_id: this.resource.id, sha256 }),
      ])
    )
  }

  @inject()
  toObject({ i18n }: HttpContext) {
    const publication = this.whenLoaded(this.resource.publication)

    return {
      ...this.pick(this.resource, [
        'id',
        'title',
        'format',
        'paperSize',
        'locale',
        'version',
        'elementCount',
        'filledPageCount',
      ]),
      coverUrl: this.#coverUrl(),
      hasUnpublishedChanges: this.resource.hasUnpublishedChanges(),
      createdAt: {
        raw: this.resource.createdAt.toISO(),
        formatted: i18n.formatDate(this.resource.createdAt, { dateStyle: 'medium' }),
      },
      updatedAt: this.#updatedAt(i18n),
      publication: publication ? ZinePublicationTransformer.transform(publication) : null,
    }
  }

  @inject()
  async forLibrary(ctx: HttpContext) {
    const base = this.toObject(ctx)
    const key = this.resource.coverKey
    return { ...base, signedCoverUrl: key ? await new ZineImage(key).signedUrl() : null }
  }

  forRecovery() {
    return {
      ...this.pick(this.resource, ['id', 'version', 'document']),
      updatedAt: this.resource.updatedAt.toISO()!,
    }
  }

  @inject()
  forEditor(ctx: HttpContext) {
    return {
      ...this.toObject(ctx),
      displayTitle: this.#displayTitle(ctx.i18n),
      publication: this.resource.publication
        ? ZinePublicationTransformer.transform(this.resource.publication).useVariant('forSharing')
        : null,
      document: this.resource.document,
      assetUrls: this.#assetUrls('zine_draft_assets.show'),
      signedAssetUrls: this.signedAssetUrls,
    }
  }

  @inject()
  async forSaveResult({ i18n }: HttpContext) {
    return {
      ...this.pick(this.resource, ['id', 'title', 'version', 'elementCount', 'filledPageCount']),
      ...(this.created !== undefined ? { created: this.created } : {}),
      ...(this.created === false
        ? {
            document: this.resource.document,
            publication: this.resource.publication
              ? ZinePublicationTransformer.transform(this.resource.publication).useVariant(
                  'forSharing'
                )
              : null,
          }
        : {}),
      coverUrl: this.#coverUrl(),
      hasUnpublishedChanges: this.resource.hasUnpublishedChanges(),
      updatedAt: this.#updatedAt(i18n),
    }
  }

  @inject()
  forAdmin({ i18n }: HttpContext) {
    const publication = this.whenLoaded(this.resource.publication).value
    const storage = this.resource.$extras.storage
    const imageCount = Number(storage?.imageCount ?? 0)
    const imageBytes = Number(storage?.imageBytes ?? 0)
    const totalBytes = Number(storage?.totalBytes ?? 0)
    const size = string.bytes.format(totalBytes) ?? '0 B'
    return {
      id: this.resource.id,
      title: this.#displayTitle(i18n),
      imageCount: { raw: imageCount, formatted: i18n.formatNumber(imageCount) },
      imageBytes: { raw: imageBytes, formatted: string.bytes.format(imageBytes) ?? '0 B' },
      totalBytes: {
        raw: totalBytes,
        formatted: storage?.missingPreviewSize ? i18n.t('admin.catalog.atLeast', { size }) : size,
      },
      owner: UserTransformer.transform(this.whenLoaded(this.resource.user))?.useVariant(
        'forCatalog'
      ),
      status: publication ? ZinePublicationStatusSlug[publication.status] : ('draft' as const),
      hasUnpublishedChanges: this.resource.hasUnpublishedChanges(),
      updated: this.#updatedAt(i18n),
    }
  }

  @inject()
  forAdminReader({ i18n }: HttpContext) {
    return {
      id: this.resource.id,
      title: this.#displayTitle(i18n),
      document: this.resource.document,
      assetUrls: this.#assetUrls('admin_zine_assets.show'),
      signedAssetUrls: this.signedAssetUrls,
    }
  }
}
