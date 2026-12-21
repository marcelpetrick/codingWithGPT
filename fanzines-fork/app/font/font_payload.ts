// flow-allow cryptography.md: SHA-256 identifies exact font bytes for deduplication and client preview, never authorization.
import { createHash } from 'node:crypto'
import { errors } from '@vinejs/vine'
import { PortableFont } from '../../shared/fanzine/font_records.js'
import { StaticFont } from '../../shared/fanzine/library_font.js'

export default class FontPayload extends StaticFont {
  readonly sha256: string

  constructor(readonly bytes: Buffer) {
    super(bytes)
    this.sha256 = createHash('sha256').update(bytes).digest('hex')
  }

  assertPortable(names: { family: string; style: string } = this) {
    try {
      new PortableFont(this.bytes).verify({
        family: names.family,
        style: names.style,
        weight: this.weight,
        path: 'fonts/' + this.sha256 + '.' + this.format,
      })
    } catch {
      throw new errors.E_VALIDATION_ERROR([
        { field: 'file', rule: 'font', message: 'Invalid bundled font' },
      ])
    }
  }

  static async fromBytes(bytes: Buffer) {
    try {
      const payload = new FontPayload(bytes)
      await payload.sample()
      return payload
    } catch {
      throw new errors.E_VALIDATION_ERROR([
        { field: 'file', rule: 'font', message: 'Invalid static font' },
      ])
    }
  }
}
