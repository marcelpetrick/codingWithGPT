import ZineImage from '#fanzine/zine_image'
import FanzineDocument from '#fanzine/fanzine_document'
import RequestLocale from '#http/request_locale'
import { urlFor } from '@adonisjs/core/services/url_builder'
import { inject } from '@adonisjs/core'
import string from '@adonisjs/core/helpers/string'
import { HttpContext } from '@adonisjs/core/http'
import { BaseTransformer } from '@adonisjs/core/transformers'
import type ZinePublication from '#models/zine_publication'
import env from '#start/env'
import UserTransformer from '#transformers/user_transformer'

export default class ZinePublicationTransformer extends BaseTransformer<ZinePublication> {
  constructor(
    resource: ZinePublication,
    private readonly signedAssetUrls: Record<string, string> = {},
    private readonly reclaimableBytes: number | null = null
  ) {
    super(resource)
  }

  #sharedUrls() {
    const baseUrl = env.get('APP_URL').replace(/\/+$/, '')
    const { publicId, coverKey, ogImageKey } = this.resource
    const sharePath = urlFor('published_zines.show', { publicId })
    return {
      baseUrl,
      sharePath,
      shareUrl: `${baseUrl}${sharePath}`,
      coverUrl: coverKey ? new ZineImage(coverKey).publishedCoverUrl(publicId) : null,
      ogImageUrl: ogImageKey ? new ZineImage(ogImageKey).socialCardUrl(publicId, baseUrl) : null,
    }
  }

  @inject()
  toObject({ i18n }: HttpContext) {
    const { sharePath, shareUrl, coverUrl, ogImageUrl } = this.#sharedUrls()
    return {
      ...this.pick(this.resource, [
        'id',
        'zineId',
        'publicId',
        'status',
        'visibility',
        'publishedVersion',
        'title',
        'description',
        'authorName',
        'locale',
        'allowDownloadFanzine',
        'moderationReason',
      ]),
      isPubliclyReadable: this.resource.isPubliclyReadable(),
      isTakenDown: this.resource.isTakenDown(),
      isIndexable: this.resource.isIndexable(),
      sharePath,
      shareUrl,
      coverUrl,
      ogImageUrl,
      publishedAt: {
        raw: this.resource.publishedAt.toISO(),
        formatted: i18n.formatDate(this.resource.publishedAt, { dateStyle: 'medium' }),
      },
    }
  }

  @inject()
  forSharing(ctx: HttpContext) {
    return {
      ...this.toObject(ctx),
      revision: this.resource.revision,
      hasSnapshot: this.resource.hasSnapshot(),
      removalTarget: this.resource.removalTarget(),
    }
  }

  @inject()
  forWithdrawal(ctx: HttpContext) {
    const raw = this.reclaimableBytes
    return {
      ...this.forSharing(ctx),
      reclaimable: raw === null ? null : { raw, formatted: string.bytes.format(raw) ?? '0 B' },
    }
  }

  @inject()
  async forReader(ctx: HttpContext) {
    const { baseUrl, shareUrl, coverUrl, ogImageUrl } = this.#sharedUrls()
    const publicId = this.resource.publicId
    // ZinePolicy.viewPublished requires a retained snapshot.
    const document = this.resource.document!
    const hashes = FanzineDocument.storedAssetIds(document)
    const assetUrls = Object.fromEntries(
      hashes.map((sha256) => [sha256, urlFor('published_zine_assets.show', { publicId, sha256 })])
    )
    const fallbackOgImageUrl = new RequestLocale(this.resource.locale).fallbackOgImageUrl(baseUrl)

    return {
      ...this.pick(this.resource, [
        'zineId',
        'publicId',
        'title',
        'description',
        'authorName',
        'locale',
        'allowDownloadFanzine',
      ]),
      isPubliclyReadable: this.resource.isPubliclyReadable(),
      isTakenDown: this.resource.isTakenDown(),
      isIndexable: this.resource.isIndexable(),
      shareUrl,
      coverUrl,
      ogImageUrl: ogImageUrl ?? fallbackOgImageUrl,
      document: {
        ...document,
        assets: Object.fromEntries(hashes.map((id) => [id, document.assets[id]])),
      },
      assetUrls,
      signedAssetUrls: this.signedAssetUrls,
      signedCoverUrl: this.resource.coverKey
        ? await new ZineImage(this.resource.coverKey).signedUrl()
        : null,
      canManage: Boolean(ctx.auth.user && ctx.auth.user.id === this.resource.userId),
    }
  }

  @inject()
  forModeration(ctx: HttpContext) {
    const moderatedAt = this.resource.moderatedAt
    const [statusKind, labelKey] = this.resource.isTakenDown()
      ? (['danger', 'zines.status.takenDown'] as const)
      : this.resource.isPubliclyReadable()
        ? (['live', 'zines.status.shared'] as const)
        : (['draft', 'zines.status.unpublished'] as const)

    return {
      ...this.toObject(ctx),
      statusKind,
      statusLabel: ctx.i18n.t(labelKey),
      author: UserTransformer.transform(this.whenLoaded(this.resource.user)),
      moderatedAt: moderatedAt
        ? {
            raw: moderatedAt.toISO(),
            formatted: ctx.i18n.formatDate(moderatedAt, {
              dateStyle: 'medium',
              timeStyle: 'short',
            }),
          }
        : null,
    }
  }
}
