/* eslint-disable prettier/prettier */
import type { AdonisEndpoint } from '@tuyau/core/types'
import type { Registry } from './schema.d.ts'
import type { ApiDefinition } from './tree.d.ts'

export type { Route, Path } from './schema.d.ts'

const placeholder: any = {}

const routes = {
  'health': {
    methods: ["GET","HEAD"],
    pattern: '/health',
    tokens: [[0,"health"]],
    types: placeholder as Registry['health']['types'],
  },
  'show_agent_card': {
    methods: ["GET","HEAD"],
    pattern: '/.well-known/agent-card.json',
    tokens: [[0,".well-known"],[0,"agent-card.json"]],
    types: placeholder as Registry['show_agent_card']['types'],
  },
  'show_llm_index': {
    methods: ["GET","HEAD"],
    pattern: '/llms.txt',
    tokens: [[0,"llms.txt"]],
    types: placeholder as Registry['show_llm_index']['types'],
  },
  'show_pricing': {
    methods: ["GET","HEAD"],
    pattern: '/pricing.md',
    tokens: [[0,"pricing.md"]],
    types: placeholder as Registry['show_pricing']['types'],
  },
  'home': {
    methods: ["GET","HEAD"],
    pattern: '/',
    tokens: [[0,"/"]],
    types: placeholder as Registry['home']['types'],
  },
  'editor': {
    methods: ["GET","HEAD"],
    pattern: '/editor',
    tokens: [[0,"editor"]],
    types: placeholder as Registry['editor']['types'],
  },
  'templates': {
    methods: ["GET","HEAD"],
    pattern: '/templates',
    tokens: [[0,"templates"]],
    types: placeholder as Registry['templates']['types'],
  },
  'guide': {
    methods: ["GET","HEAD"],
    pattern: '/guide',
    tokens: [[0,"guide"]],
    types: placeholder as Registry['guide']['types'],
  },
  'comparison': {
    methods: ["GET","HEAD"],
    pattern: '/electric-zine-maker-alternative',
    tokens: [[0,"electric-zine-maker-alternative"]],
    types: placeholder as Registry['comparison']['types'],
  },
  'privacy': {
    methods: ["GET","HEAD"],
    pattern: '/privacy',
    tokens: [[0,"privacy"]],
    types: placeholder as Registry['privacy']['types'],
  },
  'terms': {
    methods: ["GET","HEAD"],
    pattern: '/terms',
    tokens: [[0,"terms"]],
    types: placeholder as Registry['terms']['types'],
  },
  'pro_pages.show': {
    methods: ["GET","HEAD"],
    pattern: '/pro',
    tokens: [[0,"pro"]],
    types: placeholder as Registry['pro_pages.show']['types'],
  },
  'support_messages.create': {
    methods: ["GET","HEAD"],
    pattern: '/support',
    tokens: [[0,"support"]],
    types: placeholder as Registry['support_messages.create']['types'],
  },
  'support_messages.store': {
    methods: ["POST"],
    pattern: '/support',
    tokens: [[0,"support"]],
    types: placeholder as Registry['support_messages.store']['types'],
  },
  'sessions.create': {
    methods: ["GET","HEAD"],
    pattern: '/login',
    tokens: [[0,"login"]],
    types: placeholder as Registry['sessions.create']['types'],
  },
  'accounts.create': {
    methods: ["GET","HEAD"],
    pattern: '/signup',
    tokens: [[0,"signup"]],
    types: placeholder as Registry['accounts.create']['types'],
  },
  'sessions.show': {
    methods: ["GET","HEAD"],
    pattern: '/session',
    tokens: [[0,"session"]],
    types: placeholder as Registry['sessions.show']['types'],
  },
  'sessions.destroy': {
    methods: ["DELETE"],
    pattern: '/logout',
    tokens: [[0,"logout"]],
    types: placeholder as Registry['sessions.destroy']['types'],
  },
  'social_auth.redirect': {
    methods: ["POST"],
    pattern: '/oauth/:provider/redirect',
    tokens: [[0,"oauth"],[1,"provider"],[0,"redirect"]],
    types: placeholder as Registry['social_auth.redirect']['types'],
  },
  'social_auth.callback': {
    methods: ["GET","HEAD"],
    pattern: '/oauth/:provider/callback',
    tokens: [[0,"oauth"],[1,"provider"],[0,"callback"]],
    types: placeholder as Registry['social_auth.callback']['types'],
  },
  'my_fonts.index': {
    methods: ["GET","HEAD"],
    pattern: '/my-fonts',
    tokens: [[0,"my-fonts"]],
    types: placeholder as Registry['my_fonts.index']['types'],
  },
  'my_fonts.store': {
    methods: ["POST"],
    pattern: '/my-fonts',
    tokens: [[0,"my-fonts"]],
    types: placeholder as Registry['my_fonts.store']['types'],
  },
  'my_fonts.show': {
    methods: ["GET","HEAD"],
    pattern: '/my-fonts/:id',
    tokens: [[0,"my-fonts"],[1,"id"]],
    types: placeholder as Registry['my_fonts.show']['types'],
  },
  'font_notices.show': {
    methods: ["GET","HEAD"],
    pattern: '/my-fonts/:id/notices',
    tokens: [[0,"my-fonts"],[1,"id"],[0,"notices"]],
    types: placeholder as Registry['font_notices.show']['types'],
  },
  'zines.index': {
    methods: ["GET","HEAD"],
    pattern: '/zines',
    tokens: [[0,"zines"]],
    types: placeholder as Registry['zines.index']['types'],
  },
  'zines.store': {
    methods: ["POST"],
    pattern: '/zines',
    tokens: [[0,"zines"]],
    types: placeholder as Registry['zines.store']['types'],
  },
  'zines.show': {
    methods: ["GET","HEAD"],
    pattern: '/zines/:id',
    tokens: [[0,"zines"],[1,"id"]],
    types: placeholder as Registry['zines.show']['types'],
  },
  'zines.edit': {
    methods: ["GET","HEAD"],
    pattern: '/zines/:id/edit',
    tokens: [[0,"zines"],[1,"id"],[0,"edit"]],
    types: placeholder as Registry['zines.edit']['types'],
  },
  'zines.update': {
    methods: ["PUT","PATCH"],
    pattern: '/zines/:id',
    tokens: [[0,"zines"],[1,"id"]],
    types: placeholder as Registry['zines.update']['types'],
  },
  'zines.destroy': {
    methods: ["DELETE"],
    pattern: '/zines/:id',
    tokens: [[0,"zines"],[1,"id"]],
    types: placeholder as Registry['zines.destroy']['types'],
  },
  'zine_duplicates.store': {
    methods: ["POST"],
    pattern: '/zines/:id/duplicates',
    tokens: [[0,"zines"],[1,"id"],[0,"duplicates"]],
    types: placeholder as Registry['zine_duplicates.store']['types'],
  },
  'zine_covers.show': {
    methods: ["GET","HEAD"],
    pattern: '/zines/:id/cover',
    tokens: [[0,"zines"],[1,"id"],[0,"cover"]],
    types: placeholder as Registry['zine_covers.show']['types'],
  },
  'zine_creations.show': {
    methods: ["GET","HEAD"],
    pattern: '/zine-creations/:key',
    tokens: [[0,"zine-creations"],[1,"key"]],
    types: placeholder as Registry['zine_creations.show']['types'],
  },
  'zine_assets.store': {
    methods: ["POST"],
    pattern: '/zine-assets',
    tokens: [[0,"zine-assets"]],
    types: placeholder as Registry['zine_assets.store']['types'],
  },
  'zine_font_uploads.store': {
    methods: ["POST"],
    pattern: '/zine-font-uploads',
    tokens: [[0,"zine-font-uploads"]],
    types: placeholder as Registry['zine_font_uploads.store']['types'],
  },
  'zine_font_uploads.destroy': {
    methods: ["DELETE"],
    pattern: '/zine-font-uploads/:session',
    tokens: [[0,"zine-font-uploads"],[1,"session"]],
    types: placeholder as Registry['zine_font_uploads.destroy']['types'],
  },
  'zine_upload_reservations.destroy': {
    methods: ["DELETE"],
    pattern: '/zines/:zine_id/upload-reservations/:editor',
    tokens: [[0,"zines"],[1,"zine_id"],[0,"upload-reservations"],[1,"editor"]],
    types: placeholder as Registry['zine_upload_reservations.destroy']['types'],
  },
  'zine_draft_assets.show': {
    methods: ["GET","HEAD"],
    pattern: '/zines/:zine_id/assets/:sha256',
    tokens: [[0,"zines"],[1,"zine_id"],[0,"assets"],[1,"sha256"]],
    types: placeholder as Registry['zine_draft_assets.show']['types'],
  },
  'zine_draft_fonts.show': {
    methods: ["GET","HEAD"],
    pattern: '/zines/:zine_id/fonts/:sha256',
    tokens: [[0,"zines"],[1,"zine_id"],[0,"fonts"],[1,"sha256"]],
    types: placeholder as Registry['zine_draft_fonts.show']['types'],
  },
  'zine_publications.show': {
    methods: ["GET","HEAD"],
    pattern: '/zines/:zine_id/publication',
    tokens: [[0,"zines"],[1,"zine_id"],[0,"publication"]],
    types: placeholder as Registry['zine_publications.show']['types'],
  },
  'zine_publications.store': {
    methods: ["POST"],
    pattern: '/zines/:zine_id/publication',
    tokens: [[0,"zines"],[1,"zine_id"],[0,"publication"]],
    types: placeholder as Registry['zine_publications.store']['types'],
  },
  'zine_publications.destroy': {
    methods: ["DELETE"],
    pattern: '/zines/:zine_id/publication',
    tokens: [[0,"zines"],[1,"zine_id"],[0,"publication"]],
    types: placeholder as Registry['zine_publications.destroy']['types'],
  },
  'published_zines.show': {
    methods: ["GET","HEAD"],
    pattern: '/z/:publicId',
    tokens: [[0,"z"],[1,"publicId"]],
    types: placeholder as Registry['published_zines.show']['types'],
  },
  'published_zine_assets.show': {
    methods: ["GET","HEAD"],
    pattern: '/z/:publicId/assets/:sha256',
    tokens: [[0,"z"],[1,"publicId"],[0,"assets"],[1,"sha256"]],
    types: placeholder as Registry['published_zine_assets.show']['types'],
  },
  'published_zine_covers.show': {
    methods: ["GET","HEAD"],
    pattern: '/z/:publicId/cover',
    tokens: [[0,"z"],[1,"publicId"],[0,"cover"]],
    types: placeholder as Registry['published_zine_covers.show']['types'],
  },
  'published_zine_og_images': {
    methods: ["GET","HEAD"],
    pattern: '/z/:publicId/og.png',
    tokens: [[0,"z"],[1,"publicId"],[0,"og.png"]],
    types: placeholder as Registry['published_zine_og_images']['types'],
  },
  'billing_checkouts.store': {
    methods: ["POST"],
    pattern: '/billing/checkout',
    tokens: [[0,"billing"],[0,"checkout"]],
    types: placeholder as Registry['billing_checkouts.store']['types'],
  },
  'billing_portal_sessions.store': {
    methods: ["POST"],
    pattern: '/billing/portal',
    tokens: [[0,"billing"],[0,"portal"]],
    types: placeholder as Registry['billing_portal_sessions.store']['types'],
  },
  'receive_polar_webhook': {
    methods: ["POST"],
    pattern: '/webhooks/polar',
    tokens: [[0,"webhooks"],[0,"polar"]],
    types: placeholder as Registry['receive_polar_webhook']['types'],
  },
  'admin.index': {
    methods: ["GET","HEAD"],
    pattern: '/admin',
    tokens: [[0,"admin"]],
    types: placeholder as Registry['admin.index']['types'],
  },
  'admin_users.index': {
    methods: ["GET","HEAD"],
    pattern: '/admin/users',
    tokens: [[0,"admin"],[0,"users"]],
    types: placeholder as Registry['admin_users.index']['types'],
  },
  'admin_zines.index': {
    methods: ["GET","HEAD"],
    pattern: '/admin/fanzines',
    tokens: [[0,"admin"],[0,"fanzines"]],
    types: placeholder as Registry['admin_zines.index']['types'],
  },
  'admin_zines.show': {
    methods: ["GET","HEAD"],
    pattern: '/admin/fanzines/:id',
    tokens: [[0,"admin"],[0,"fanzines"],[1,"id"]],
    types: placeholder as Registry['admin_zines.show']['types'],
  },
  'admin_zine_assets.show': {
    methods: ["GET","HEAD"],
    pattern: '/admin/fanzines/:zine_id/assets/:sha256',
    tokens: [[0,"admin"],[0,"fanzines"],[1,"zine_id"],[0,"assets"],[1,"sha256"]],
    types: placeholder as Registry['admin_zine_assets.show']['types'],
  },
  'admin_zine_fonts.show': {
    methods: ["GET","HEAD"],
    pattern: '/admin/fanzines/:zine_id/fonts/:sha256',
    tokens: [[0,"admin"],[0,"fanzines"],[1,"zine_id"],[0,"fonts"],[1,"sha256"]],
    types: placeholder as Registry['admin_zine_fonts.show']['types'],
  },
  'admin_zine_publications.index': {
    methods: ["GET","HEAD"],
    pattern: '/admin/zines',
    tokens: [[0,"admin"],[0,"zines"]],
    types: placeholder as Registry['admin_zine_publications.index']['types'],
  },
  'zine_moderations.store': {
    methods: ["POST"],
    pattern: '/admin/zines/:id/moderation',
    tokens: [[0,"admin"],[0,"zines"],[1,"id"],[0,"moderation"]],
    types: placeholder as Registry['zine_moderations.store']['types'],
  },
  'localized.home': {
    methods: ["GET","HEAD"],
    pattern: '/:locale',
    tokens: [[1,"locale"]],
    types: placeholder as Registry['localized.home']['types'],
  },
  'localized.editor': {
    methods: ["GET","HEAD"],
    pattern: '/:locale/editor',
    tokens: [[1,"locale"],[0,"editor"]],
    types: placeholder as Registry['localized.editor']['types'],
  },
  'localized.templates': {
    methods: ["GET","HEAD"],
    pattern: '/:locale/templates',
    tokens: [[1,"locale"],[0,"templates"]],
    types: placeholder as Registry['localized.templates']['types'],
  },
  'localized.guide': {
    methods: ["GET","HEAD"],
    pattern: '/:locale/guide',
    tokens: [[1,"locale"],[0,"guide"]],
    types: placeholder as Registry['localized.guide']['types'],
  },
  'localized.comparison': {
    methods: ["GET","HEAD"],
    pattern: '/:locale/electric-zine-maker-alternative',
    tokens: [[1,"locale"],[0,"electric-zine-maker-alternative"]],
    types: placeholder as Registry['localized.comparison']['types'],
  },
  'localized.privacy': {
    methods: ["GET","HEAD"],
    pattern: '/:locale/privacy',
    tokens: [[1,"locale"],[0,"privacy"]],
    types: placeholder as Registry['localized.privacy']['types'],
  },
  'localized.terms': {
    methods: ["GET","HEAD"],
    pattern: '/:locale/terms',
    tokens: [[1,"locale"],[0,"terms"]],
    types: placeholder as Registry['localized.terms']['types'],
  },
  'localized.pro_pages.show': {
    methods: ["GET","HEAD"],
    pattern: '/:locale/pro',
    tokens: [[1,"locale"],[0,"pro"]],
    types: placeholder as Registry['localized.pro_pages.show']['types'],
  },
  'localized.support_messages.create': {
    methods: ["GET","HEAD"],
    pattern: '/:locale/support',
    tokens: [[1,"locale"],[0,"support"]],
    types: placeholder as Registry['localized.support_messages.create']['types'],
  },
  'localized.support_messages.store': {
    methods: ["POST"],
    pattern: '/:locale/support',
    tokens: [[1,"locale"],[0,"support"]],
    types: placeholder as Registry['localized.support_messages.store']['types'],
  },
  'localized.zines.index': {
    methods: ["GET","HEAD"],
    pattern: '/:locale/zines',
    tokens: [[1,"locale"],[0,"zines"]],
    types: placeholder as Registry['localized.zines.index']['types'],
  },
  'localized.zines.edit': {
    methods: ["GET","HEAD"],
    pattern: '/:locale/zines/:id/edit',
    tokens: [[1,"locale"],[0,"zines"],[1,"id"],[0,"edit"]],
    types: placeholder as Registry['localized.zines.edit']['types'],
  },
  'localized.billing_checkouts.store': {
    methods: ["POST"],
    pattern: '/:locale/billing/checkout',
    tokens: [[1,"locale"],[0,"billing"],[0,"checkout"]],
    types: placeholder as Registry['localized.billing_checkouts.store']['types'],
  },
  'localized.billing_portal_sessions.store': {
    methods: ["POST"],
    pattern: '/:locale/billing/portal',
    tokens: [[1,"locale"],[0,"billing"],[0,"portal"]],
    types: placeholder as Registry['localized.billing_portal_sessions.store']['types'],
  },
  'localized.sessions.create': {
    methods: ["GET","HEAD"],
    pattern: '/:locale/login',
    tokens: [[1,"locale"],[0,"login"]],
    types: placeholder as Registry['localized.sessions.create']['types'],
  },
  'localized.accounts.create': {
    methods: ["GET","HEAD"],
    pattern: '/:locale/signup',
    tokens: [[1,"locale"],[0,"signup"]],
    types: placeholder as Registry['localized.accounts.create']['types'],
  },
  'localized.sessions.destroy': {
    methods: ["DELETE"],
    pattern: '/:locale/logout',
    tokens: [[1,"locale"],[0,"logout"]],
    types: placeholder as Registry['localized.sessions.destroy']['types'],
  },
} as const satisfies Record<string, AdonisEndpoint>

export { routes }

export const registry = {
  routes,
  $tree: {} as ApiDefinition,
}

declare module '@tuyau/core/types' {
  export interface UserRegistry {
    routes: typeof routes
    $tree: ApiDefinition
  }
}
