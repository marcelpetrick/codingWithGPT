import string from '@adonisjs/core/helpers/string'
import { BaseTransformer } from '@adonisjs/core/transformers'
import type ZineAsset from '#models/zine_asset'

export default class ZineAssetTransformer extends BaseTransformer<ZineAsset> {
  toObject() {
    return {
      ...this.pick(this.resource, ['id', 'sha256', 'mimeType', 'naturalWidth', 'naturalHeight']),
      bytes: {
        raw: this.resource.bytes,
        formatted: string.bytes.format(this.resource.bytes) ?? '0 B',
      },
    }
  }
}
