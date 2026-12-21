import { BaseTransformer } from '@adonisjs/core/transformers'
import type FontFile from '#models/font_file'

export default class FontFileTransformer extends BaseTransformer<FontFile> {
  toObject() {
    return this.pick(this.resource, ['id', 'family', 'style', 'weight', 'sha256'])
  }
}
