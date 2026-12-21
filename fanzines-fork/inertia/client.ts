import type { HeadManagerTitleCallback } from '@inertiajs/core'
import { registry } from '@generated/registry'
import { createTuyau } from '@tuyau/core/client'

const APP_NAME = import.meta.env.VITE_APP_NAME || 'Fanzines'

export const client = createTuyau({
  baseUrl: '/',
  registry,
})

export const formatPageTitle: HeadManagerTitleCallback = (title, page) => {
  if (page?.props?.hideBranding === true) {
    return title || APP_NAME
  }
  return title ? `${title} | ${APP_NAME}` : APP_NAME
}
