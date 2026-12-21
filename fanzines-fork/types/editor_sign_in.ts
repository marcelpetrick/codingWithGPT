import type { AppLocale } from '#values/locales'

export type EditorIntent = {
  key?: string
  locale: AppLocale
  state: string
}

export type EditorSignIn = {
  key?: string
  userId: number | null
}

export type EditorReturn = {
  token: string
  signIn: EditorSignIn
  error?: string
}
