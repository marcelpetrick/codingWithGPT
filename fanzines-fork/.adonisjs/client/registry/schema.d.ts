/* eslint-disable prettier/prettier */
/// <reference path="../manifest.d.ts" />

import type { ExtractBody, ExtractErrorResponse, ExtractQuery, ExtractQueryForGet, ExtractRawResponse, ExtractResponse, Method, PathWithRegistry, PatternsByMethod, RouteWithRegistry } from '@tuyau/core/types'
import type { InferInput, SimpleError } from '@vinejs/vine/types'
import type { routes } from './index.ts'

export type ParamValue = string | number | bigint | boolean

export interface Registry {
  'health': {
    methods: ["GET","HEAD"]
    pattern: '/health'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: unknown
      errorResponse: unknown
      rawResponse: ExtractRawResponse<unknown>
    }
  }
  'show_agent_card': {
    methods: ["GET","HEAD"]
    pattern: '/.well-known/agent-card.json'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/show_agent_card_controller').default['handle']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/show_agent_card_controller').default['handle']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/show_agent_card_controller').default['handle']>>>
    }
  }
  'show_llm_index': {
    methods: ["GET","HEAD"]
    pattern: '/llms.txt'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/show_llm_index_controller').default['handle']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/show_llm_index_controller').default['handle']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/show_llm_index_controller').default['handle']>>>
    }
  }
  'show_pricing': {
    methods: ["GET","HEAD"]
    pattern: '/pricing.md'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/show_pricing_controller').default['handle']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/show_pricing_controller').default['handle']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/show_pricing_controller').default['handle']>>>
    }
  }
  'home': {
    methods: ["GET","HEAD"]
    pattern: '/'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: unknown
      errorResponse: unknown
      rawResponse: ExtractRawResponse<unknown>
    }
  }
  'editor': {
    methods: ["GET","HEAD"]
    pattern: '/editor'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: ExtractQueryForGet<InferInput<(typeof import('#validators/social_auth').editorReturnValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/zines_controller').default['create']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/zines_controller').default['create']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/zines_controller').default['create']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'templates': {
    methods: ["GET","HEAD"]
    pattern: '/templates'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: unknown
      errorResponse: unknown
      rawResponse: ExtractRawResponse<unknown>
    }
  }
  'guide': {
    methods: ["GET","HEAD"]
    pattern: '/guide'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: unknown
      errorResponse: unknown
      rawResponse: ExtractRawResponse<unknown>
    }
  }
  'comparison': {
    methods: ["GET","HEAD"]
    pattern: '/electric-zine-maker-alternative'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: unknown
      errorResponse: unknown
      rawResponse: ExtractRawResponse<unknown>
    }
  }
  'privacy': {
    methods: ["GET","HEAD"]
    pattern: '/privacy'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: unknown
      errorResponse: unknown
      rawResponse: ExtractRawResponse<unknown>
    }
  }
  'terms': {
    methods: ["GET","HEAD"]
    pattern: '/terms'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: unknown
      errorResponse: unknown
      rawResponse: ExtractRawResponse<unknown>
    }
  }
  'pro_pages.show': {
    methods: ["GET","HEAD"]
    pattern: '/pro'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: ExtractQueryForGet<InferInput<(typeof import('#validators/billing').showProValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/pro_pages_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/pro_pages_controller').default['show']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/pro_pages_controller').default['show']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'support_messages.create': {
    methods: ["GET","HEAD"]
    pattern: '/support'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/support_messages_controller').default['create']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/support_messages_controller').default['create']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/support_messages_controller').default['create']>>>
    }
  }
  'support_messages.store': {
    methods: ["POST"]
    pattern: '/support'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/support_message').createSupportMessageValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/support_message').createSupportMessageValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/support_messages_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/support_messages_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/support_messages_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'sessions.create': {
    methods: ["GET","HEAD"]
    pattern: '/login'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/sessions_controller').default['create']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/sessions_controller').default['create']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/sessions_controller').default['create']>>>
    }
  }
  'accounts.create': {
    methods: ["GET","HEAD"]
    pattern: '/signup'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/accounts_controller').default['create']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/accounts_controller').default['create']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/accounts_controller').default['create']>>>
    }
  }
  'sessions.show': {
    methods: ["GET","HEAD"]
    pattern: '/session'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/sessions_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/sessions_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/sessions_controller').default['show']>>>
    }
  }
  'sessions.destroy': {
    methods: ["DELETE"]
    pattern: '/logout'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/sessions_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/sessions_controller').default['destroy']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/sessions_controller').default['destroy']>>>
    }
  }
  'social_auth.redirect': {
    methods: ["POST"]
    pattern: '/oauth/:provider/redirect'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/social_auth').redirectSocialAuthValidator)>>
      paramsTuple: [ParamValue]
      params: { provider: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/social_auth').redirectSocialAuthValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/social_auth_controller').default['redirect']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/social_auth_controller').default['redirect']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/social_auth_controller').default['redirect']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'social_auth.callback': {
    methods: ["GET","HEAD"]
    pattern: '/oauth/:provider/callback'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { provider: ParamValue }
      query: ExtractQueryForGet<InferInput<(typeof import('#validators/social_auth').editorCallbackValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/social_auth_controller').default['callback']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/social_auth_controller').default['callback']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/social_auth_controller').default['callback']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'my_fonts.index': {
    methods: ["GET","HEAD"]
    pattern: '/my-fonts'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: ExtractQueryForGet<InferInput<(typeof import('#validators/my_font').libraryValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/my_fonts_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/my_fonts_controller').default['index']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/my_fonts_controller').default['index']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'my_fonts.store': {
    methods: ["POST"]
    pattern: '/my-fonts'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/my_font').uploadFontValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/my_font').uploadFontValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/my_fonts_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/my_fonts_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/my_fonts_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'my_fonts.show': {
    methods: ["GET","HEAD"]
    pattern: '/my-fonts/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/my_fonts_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/my_fonts_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/my_fonts_controller').default['show']>>>
    }
  }
  'font_notices.show': {
    methods: ["GET","HEAD"]
    pattern: '/my-fonts/:id/notices'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/font_notices_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/font_notices_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/font_notices_controller').default['show']>>>
    }
  }
  'zines.index': {
    methods: ["GET","HEAD"]
    pattern: '/zines'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: ExtractQueryForGet<InferInput<(typeof import('#validators/zine').listZinesValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/zines_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/zines_controller').default['index']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/zines_controller').default['index']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'zines.store': {
    methods: ["POST"]
    pattern: '/zines'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/zine').createZineValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/zine').createZineValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/zines_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/zines_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/zines_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'zines.show': {
    methods: ["GET","HEAD"]
    pattern: '/zines/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/zines_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/zines_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/zines_controller').default['show']>>>
    }
  }
  'zines.edit': {
    methods: ["GET","HEAD"]
    pattern: '/zines/:id/edit'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/zines_controller').default['edit']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/zines_controller').default['edit']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/zines_controller').default['edit']>>>
    }
  }
  'zines.update': {
    methods: ["PUT","PATCH"]
    pattern: '/zines/:id'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/zine').updateZineValidator)>>
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/zine').updateZineValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/zines_controller').default['update']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/zines_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/zines_controller').default['update']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'zines.destroy': {
    methods: ["DELETE"]
    pattern: '/zines/:id'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/zine').zineLocaleValidator)>>
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/zine').zineLocaleValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/zines_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/zines_controller').default['destroy']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/zines_controller').default['destroy']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'zine_duplicates.store': {
    methods: ["POST"]
    pattern: '/zines/:id/duplicates'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/zine').duplicateZineValidator)>>
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/zine').duplicateZineValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/zine_duplicates_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/zine_duplicates_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/zine_duplicates_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'zine_covers.show': {
    methods: ["GET","HEAD"]
    pattern: '/zines/:id/cover'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/zine_covers_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/zine_covers_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/zine_covers_controller').default['show']>>>
    }
  }
  'zine_creations.show': {
    methods: ["GET","HEAD"]
    pattern: '/zine-creations/:key'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { key: ParamValue }
      query: ExtractQueryForGet<InferInput<(typeof import('#validators/zine').showZineCreationValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/zine_creations_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/zine_creations_controller').default['show']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/zine_creations_controller').default['show']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'zine_assets.store': {
    methods: ["POST"]
    pattern: '/zine-assets'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/zine_asset').uploadZineAssetValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/zine_asset').uploadZineAssetValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/zine_assets_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/zine_assets_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/zine_assets_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'zine_font_uploads.store': {
    methods: ["POST"]
    pattern: '/zine-font-uploads'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/zine_font_upload').uploadZineFontValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/zine_font_upload').uploadZineFontValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/zine_font_uploads_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/zine_font_uploads_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/zine_font_uploads_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'zine_font_uploads.destroy': {
    methods: ["DELETE"]
    pattern: '/zine-font-uploads/:session'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/zine_font_upload').releaseZineFontsValidator)>>
      paramsTuple: [ParamValue]
      params: { session: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/zine_font_upload').releaseZineFontsValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/zine_font_uploads_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/zine_font_uploads_controller').default['destroy']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/zine_font_uploads_controller').default['destroy']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'zine_upload_reservations.destroy': {
    methods: ["DELETE"]
    pattern: '/zines/:zine_id/upload-reservations/:editor'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { zine_id: ParamValue; editor: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/zine_upload_reservations_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/zine_upload_reservations_controller').default['destroy']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/zine_upload_reservations_controller').default['destroy']>>>
    }
  }
  'zine_draft_assets.show': {
    methods: ["GET","HEAD"]
    pattern: '/zines/:zine_id/assets/:sha256'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { zine_id: ParamValue; sha256: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/zine_draft_assets_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/zine_draft_assets_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/zine_draft_assets_controller').default['show']>>>
    }
  }
  'zine_draft_fonts.show': {
    methods: ["GET","HEAD"]
    pattern: '/zines/:zine_id/fonts/:sha256'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { zine_id: ParamValue; sha256: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/zine_draft_fonts_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/zine_draft_fonts_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/zine_draft_fonts_controller').default['show']>>>
    }
  }
  'zine_publications.show': {
    methods: ["GET","HEAD"]
    pattern: '/zines/:zine_id/publication'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { zine_id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/zine_publications_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/zine_publications_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/zine_publications_controller').default['show']>>>
    }
  }
  'zine_publications.store': {
    methods: ["POST"]
    pattern: '/zines/:zine_id/publication'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/zine_publication').publishZineValidator)>>
      paramsTuple: [ParamValue]
      params: { zine_id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/zine_publication').publishZineValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/zine_publications_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/zine_publications_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/zine_publications_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'zine_publications.destroy': {
    methods: ["DELETE"]
    pattern: '/zines/:zine_id/publication'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/zine_publication').unpublishZineValidator)>>
      paramsTuple: [ParamValue]
      params: { zine_id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/zine_publication').unpublishZineValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/zine_publications_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/zine_publications_controller').default['destroy']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/zine_publications_controller').default['destroy']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'published_zines.show': {
    methods: ["GET","HEAD"]
    pattern: '/z/:publicId'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { publicId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/published_zines_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/published_zines_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/published_zines_controller').default['show']>>>
    }
  }
  'published_zine_assets.show': {
    methods: ["GET","HEAD"]
    pattern: '/z/:publicId/assets/:sha256'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { publicId: ParamValue; sha256: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/published_zine_assets_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/published_zine_assets_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/published_zine_assets_controller').default['show']>>>
    }
  }
  'published_zine_covers.show': {
    methods: ["GET","HEAD"]
    pattern: '/z/:publicId/cover'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { publicId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/published_zine_covers_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/published_zine_covers_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/published_zine_covers_controller').default['show']>>>
    }
  }
  'published_zine_og_images': {
    methods: ["GET","HEAD"]
    pattern: '/z/:publicId/og.png'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { publicId: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/published_zine_og_images_controller').default['handle']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/published_zine_og_images_controller').default['handle']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/published_zine_og_images_controller').default['handle']>>>
    }
  }
  'billing_checkouts.store': {
    methods: ["POST"]
    pattern: '/billing/checkout'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/billing').createBillingCheckoutValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/billing').createBillingCheckoutValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/billing_checkouts_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/billing_checkouts_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/billing_checkouts_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'billing_portal_sessions.store': {
    methods: ["POST"]
    pattern: '/billing/portal'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/billing_portal_sessions_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/billing_portal_sessions_controller').default['store']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/billing_portal_sessions_controller').default['store']>>>
    }
  }
  'receive_polar_webhook': {
    methods: ["POST"]
    pattern: '/webhooks/polar'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/receive_polar_webhook_controller').default['handle']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/receive_polar_webhook_controller').default['handle']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/receive_polar_webhook_controller').default['handle']>>>
    }
  }
  'admin.index': {
    methods: ["GET","HEAD"]
    pattern: '/admin'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_controller').default['index']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin_controller').default['index']>>>
    }
  }
  'admin_users.index': {
    methods: ["GET","HEAD"]
    pattern: '/admin/users'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: ExtractQueryForGet<InferInput<(typeof import('#validators/user').listAdminUsersValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_users_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_users_controller').default['index']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin_users_controller').default['index']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin_zines.index': {
    methods: ["GET","HEAD"]
    pattern: '/admin/fanzines'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: ExtractQueryForGet<InferInput<(typeof import('#validators/zine').listAdminZinesValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_zines_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_zines_controller').default['index']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin_zines_controller').default['index']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'admin_zines.show': {
    methods: ["GET","HEAD"]
    pattern: '/admin/fanzines/:id'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_zines_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_zines_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin_zines_controller').default['show']>>>
    }
  }
  'admin_zine_assets.show': {
    methods: ["GET","HEAD"]
    pattern: '/admin/fanzines/:zine_id/assets/:sha256'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { zine_id: ParamValue; sha256: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_zine_assets_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_zine_assets_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin_zine_assets_controller').default['show']>>>
    }
  }
  'admin_zine_fonts.show': {
    methods: ["GET","HEAD"]
    pattern: '/admin/fanzines/:zine_id/fonts/:sha256'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { zine_id: ParamValue; sha256: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/zine_draft_fonts_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/zine_draft_fonts_controller').default['show']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/zine_draft_fonts_controller').default['show']>>>
    }
  }
  'admin_zine_publications.index': {
    methods: ["GET","HEAD"]
    pattern: '/admin/zines'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: ExtractQueryForGet<InferInput<(typeof import('#validators/zine_moderation').listModerationPublicationsValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/admin_zine_publications_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/admin_zine_publications_controller').default['index']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/admin_zine_publications_controller').default['index']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'zine_moderations.store': {
    methods: ["POST"]
    pattern: '/admin/zines/:id/moderation'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/zine_moderation').moderateZineValidator)>>
      paramsTuple: [ParamValue]
      params: { id: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/zine_moderation').moderateZineValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/zine_moderations_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/zine_moderations_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/zine_moderations_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'localized.home': {
    methods: ["GET","HEAD"]
    pattern: '/:locale'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: unknown
      errorResponse: unknown
      rawResponse: ExtractRawResponse<unknown>
    }
  }
  'localized.editor': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/editor'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQueryForGet<InferInput<(typeof import('#validators/social_auth').editorReturnValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/zines_controller').default['create']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/zines_controller').default['create']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/zines_controller').default['create']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'localized.templates': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/templates'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: unknown
      errorResponse: unknown
      rawResponse: ExtractRawResponse<unknown>
    }
  }
  'localized.guide': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/guide'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: unknown
      errorResponse: unknown
      rawResponse: ExtractRawResponse<unknown>
    }
  }
  'localized.comparison': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/electric-zine-maker-alternative'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: unknown
      errorResponse: unknown
      rawResponse: ExtractRawResponse<unknown>
    }
  }
  'localized.privacy': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/privacy'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: unknown
      errorResponse: unknown
      rawResponse: ExtractRawResponse<unknown>
    }
  }
  'localized.terms': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/terms'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: unknown
      errorResponse: unknown
      rawResponse: ExtractRawResponse<unknown>
    }
  }
  'localized.pro_pages.show': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/pro'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQueryForGet<InferInput<(typeof import('#validators/billing').showProValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/pro_pages_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/pro_pages_controller').default['show']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/pro_pages_controller').default['show']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'localized.support_messages.create': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/support'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/support_messages_controller').default['create']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/support_messages_controller').default['create']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/support_messages_controller').default['create']>>>
    }
  }
  'localized.support_messages.store': {
    methods: ["POST"]
    pattern: '/:locale/support'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/support_message').createSupportMessageValidator)>>
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/support_message').createSupportMessageValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/support_messages_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/support_messages_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/support_messages_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'localized.zines.index': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/zines'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQueryForGet<InferInput<(typeof import('#validators/zine').listZinesValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/zines_controller').default['index']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/zines_controller').default['index']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/zines_controller').default['index']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'localized.zines.edit': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/zines/:id/edit'
    types: {
      body: {}
      paramsTuple: [ParamValue, ParamValue]
      params: { locale: ParamValue; id: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/zines_controller').default['edit']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/zines_controller').default['edit']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/zines_controller').default['edit']>>>
    }
  }
  'localized.billing_checkouts.store': {
    methods: ["POST"]
    pattern: '/:locale/billing/checkout'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/billing').createBillingCheckoutValidator)>>
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: ExtractQuery<InferInput<(typeof import('#validators/billing').createBillingCheckoutValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/billing_checkouts_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/billing_checkouts_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/billing_checkouts_controller').default['store']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'localized.billing_portal_sessions.store': {
    methods: ["POST"]
    pattern: '/:locale/billing/portal'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/billing_portal_sessions_controller').default['store']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/billing_portal_sessions_controller').default['store']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/billing_portal_sessions_controller').default['store']>>>
    }
  }
  'localized.sessions.create': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/login'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/sessions_controller').default['create']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/sessions_controller').default['create']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/sessions_controller').default['create']>>>
    }
  }
  'localized.accounts.create': {
    methods: ["GET","HEAD"]
    pattern: '/:locale/signup'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/accounts_controller').default['create']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/accounts_controller').default['create']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/accounts_controller').default['create']>>>
    }
  }
  'localized.sessions.destroy': {
    methods: ["DELETE"]
    pattern: '/:locale/logout'
    types: {
      body: {}
      paramsTuple: [ParamValue]
      params: { locale: ParamValue }
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/sessions_controller').default['destroy']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/sessions_controller').default['destroy']>>>
      rawResponse: ExtractRawResponse<Awaited<ReturnType<import('#controllers/sessions_controller').default['destroy']>>>
    }
  }
}

export namespace Route {
  export type Request<Name extends keyof typeof routes> = RouteWithRegistry.Request<typeof routes, Name>
  export type Response<Name extends keyof typeof routes> = RouteWithRegistry.Response<typeof routes, Name>
  export type Params<Name extends keyof typeof routes> = RouteWithRegistry.Params<typeof routes, Name>
  export type Body<Name extends keyof typeof routes> = RouteWithRegistry.Body<typeof routes, Name>
  export type Query<Name extends keyof typeof routes> = RouteWithRegistry.Query<typeof routes, Name>
  export type Error<Name extends keyof typeof routes> = RouteWithRegistry.Error<typeof routes, Name>
}

export namespace Path {
  export type Request<M extends Method, P extends PatternsByMethod<typeof routes, M>> =
    PathWithRegistry.Request<typeof routes, M, P>
  export type Response<M extends Method, P extends PatternsByMethod<typeof routes, M>> =
    PathWithRegistry.Response<typeof routes, M, P>
  export type Params<M extends Method, P extends PatternsByMethod<typeof routes, M>> =
    PathWithRegistry.Params<typeof routes, M, P>
  export type Body<M extends Method, P extends PatternsByMethod<typeof routes, M>> =
    PathWithRegistry.Body<typeof routes, M, P>
  export type Query<M extends Method, P extends PatternsByMethod<typeof routes, M>> =
    PathWithRegistry.Query<typeof routes, M, P>
  export type Error<M extends Method, P extends PatternsByMethod<typeof routes, M>> =
    PathWithRegistry.Error<typeof routes, M, P>
}
