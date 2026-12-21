import vine from '@vinejs/vine'
import { LOCALES } from '#values/locales'

export const redirectSocialAuthValidator = vine.create({
  handoffKey: vine.string().uuid().optional(),
  next: vine.enum(['editor', 'zines'] as const).optional(),
  plan: vine.enum(['annual', 'once'] as const).optional(),
  locale: vine.enum(LOCALES.map(({ code }) => code)).optional(),
})

export const editorCallbackValidator = vine.create({
  state: vine.string().optional(),
})

export const editorReturnValidator = vine.create({
  signIn: vine.string().uuid().optional(),
})
