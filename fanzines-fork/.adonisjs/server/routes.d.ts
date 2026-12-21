import '@adonisjs/core/types/http'

type ParamValue = string | number | bigint | boolean

export type ScannedRoutes = {
  ALL: {
    'health': { paramsTuple?: []; params?: {} }
    'show_agent_card': { paramsTuple?: []; params?: {} }
    'show_llm_index': { paramsTuple?: []; params?: {} }
    'show_pricing': { paramsTuple?: []; params?: {} }
    'home': { paramsTuple?: []; params?: {} }
    'editor': { paramsTuple?: []; params?: {} }
    'templates': { paramsTuple?: []; params?: {} }
    'guide': { paramsTuple?: []; params?: {} }
    'comparison': { paramsTuple?: []; params?: {} }
    'privacy': { paramsTuple?: []; params?: {} }
    'terms': { paramsTuple?: []; params?: {} }
    'pro_pages.show': { paramsTuple?: []; params?: {} }
    'support_messages.create': { paramsTuple?: []; params?: {} }
    'support_messages.store': { paramsTuple?: []; params?: {} }
    'sessions.create': { paramsTuple?: []; params?: {} }
    'accounts.create': { paramsTuple?: []; params?: {} }
    'sessions.show': { paramsTuple?: []; params?: {} }
    'sessions.destroy': { paramsTuple?: []; params?: {} }
    'social_auth.redirect': { paramsTuple: [ParamValue]; params: {'provider': ParamValue} }
    'social_auth.callback': { paramsTuple: [ParamValue]; params: {'provider': ParamValue} }
    'my_fonts.index': { paramsTuple?: []; params?: {} }
    'my_fonts.store': { paramsTuple?: []; params?: {} }
    'my_fonts.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'font_notices.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'zines.index': { paramsTuple?: []; params?: {} }
    'zines.store': { paramsTuple?: []; params?: {} }
    'zines.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'zines.edit': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'zines.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'zines.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'zine_duplicates.store': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'zine_covers.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'zine_creations.show': { paramsTuple: [ParamValue]; params: {'key': ParamValue} }
    'zine_assets.store': { paramsTuple?: []; params?: {} }
    'zine_font_uploads.store': { paramsTuple?: []; params?: {} }
    'zine_font_uploads.destroy': { paramsTuple: [ParamValue]; params: {'session': ParamValue} }
    'zine_upload_reservations.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'zine_id': ParamValue,'editor': ParamValue} }
    'zine_draft_assets.show': { paramsTuple: [ParamValue,ParamValue]; params: {'zine_id': ParamValue,'sha256': ParamValue} }
    'zine_draft_fonts.show': { paramsTuple: [ParamValue,ParamValue]; params: {'zine_id': ParamValue,'sha256': ParamValue} }
    'zine_publications.show': { paramsTuple: [ParamValue]; params: {'zine_id': ParamValue} }
    'zine_publications.store': { paramsTuple: [ParamValue]; params: {'zine_id': ParamValue} }
    'zine_publications.destroy': { paramsTuple: [ParamValue]; params: {'zine_id': ParamValue} }
    'published_zines.show': { paramsTuple: [ParamValue]; params: {'publicId': ParamValue} }
    'published_zine_assets.show': { paramsTuple: [ParamValue,ParamValue]; params: {'publicId': ParamValue,'sha256': ParamValue} }
    'published_zine_covers.show': { paramsTuple: [ParamValue]; params: {'publicId': ParamValue} }
    'published_zine_og_images': { paramsTuple: [ParamValue]; params: {'publicId': ParamValue} }
    'billing_checkouts.store': { paramsTuple?: []; params?: {} }
    'billing_portal_sessions.store': { paramsTuple?: []; params?: {} }
    'receive_polar_webhook': { paramsTuple?: []; params?: {} }
    'admin.index': { paramsTuple?: []; params?: {} }
    'admin_users.index': { paramsTuple?: []; params?: {} }
    'admin_zines.index': { paramsTuple?: []; params?: {} }
    'admin_zines.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin_zine_assets.show': { paramsTuple: [ParamValue,ParamValue]; params: {'zine_id': ParamValue,'sha256': ParamValue} }
    'admin_zine_fonts.show': { paramsTuple: [ParamValue,ParamValue]; params: {'zine_id': ParamValue,'sha256': ParamValue} }
    'admin_zine_publications.index': { paramsTuple?: []; params?: {} }
    'zine_moderations.store': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'localized.home': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'localized.editor': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'localized.templates': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'localized.guide': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'localized.comparison': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'localized.privacy': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'localized.terms': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'localized.pro_pages.show': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'localized.support_messages.create': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'localized.support_messages.store': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'localized.zines.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'localized.zines.edit': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'localized.billing_checkouts.store': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'localized.billing_portal_sessions.store': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'localized.sessions.create': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'localized.accounts.create': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'localized.sessions.destroy': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
  }
  GET: {
    'health': { paramsTuple?: []; params?: {} }
    'show_agent_card': { paramsTuple?: []; params?: {} }
    'show_llm_index': { paramsTuple?: []; params?: {} }
    'show_pricing': { paramsTuple?: []; params?: {} }
    'home': { paramsTuple?: []; params?: {} }
    'editor': { paramsTuple?: []; params?: {} }
    'templates': { paramsTuple?: []; params?: {} }
    'guide': { paramsTuple?: []; params?: {} }
    'comparison': { paramsTuple?: []; params?: {} }
    'privacy': { paramsTuple?: []; params?: {} }
    'terms': { paramsTuple?: []; params?: {} }
    'pro_pages.show': { paramsTuple?: []; params?: {} }
    'support_messages.create': { paramsTuple?: []; params?: {} }
    'sessions.create': { paramsTuple?: []; params?: {} }
    'accounts.create': { paramsTuple?: []; params?: {} }
    'sessions.show': { paramsTuple?: []; params?: {} }
    'social_auth.callback': { paramsTuple: [ParamValue]; params: {'provider': ParamValue} }
    'my_fonts.index': { paramsTuple?: []; params?: {} }
    'my_fonts.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'font_notices.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'zines.index': { paramsTuple?: []; params?: {} }
    'zines.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'zines.edit': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'zine_covers.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'zine_creations.show': { paramsTuple: [ParamValue]; params: {'key': ParamValue} }
    'zine_draft_assets.show': { paramsTuple: [ParamValue,ParamValue]; params: {'zine_id': ParamValue,'sha256': ParamValue} }
    'zine_draft_fonts.show': { paramsTuple: [ParamValue,ParamValue]; params: {'zine_id': ParamValue,'sha256': ParamValue} }
    'zine_publications.show': { paramsTuple: [ParamValue]; params: {'zine_id': ParamValue} }
    'published_zines.show': { paramsTuple: [ParamValue]; params: {'publicId': ParamValue} }
    'published_zine_assets.show': { paramsTuple: [ParamValue,ParamValue]; params: {'publicId': ParamValue,'sha256': ParamValue} }
    'published_zine_covers.show': { paramsTuple: [ParamValue]; params: {'publicId': ParamValue} }
    'published_zine_og_images': { paramsTuple: [ParamValue]; params: {'publicId': ParamValue} }
    'admin.index': { paramsTuple?: []; params?: {} }
    'admin_users.index': { paramsTuple?: []; params?: {} }
    'admin_zines.index': { paramsTuple?: []; params?: {} }
    'admin_zines.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin_zine_assets.show': { paramsTuple: [ParamValue,ParamValue]; params: {'zine_id': ParamValue,'sha256': ParamValue} }
    'admin_zine_fonts.show': { paramsTuple: [ParamValue,ParamValue]; params: {'zine_id': ParamValue,'sha256': ParamValue} }
    'admin_zine_publications.index': { paramsTuple?: []; params?: {} }
    'localized.home': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'localized.editor': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'localized.templates': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'localized.guide': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'localized.comparison': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'localized.privacy': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'localized.terms': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'localized.pro_pages.show': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'localized.support_messages.create': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'localized.zines.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'localized.zines.edit': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'localized.sessions.create': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'localized.accounts.create': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
  }
  HEAD: {
    'health': { paramsTuple?: []; params?: {} }
    'show_agent_card': { paramsTuple?: []; params?: {} }
    'show_llm_index': { paramsTuple?: []; params?: {} }
    'show_pricing': { paramsTuple?: []; params?: {} }
    'home': { paramsTuple?: []; params?: {} }
    'editor': { paramsTuple?: []; params?: {} }
    'templates': { paramsTuple?: []; params?: {} }
    'guide': { paramsTuple?: []; params?: {} }
    'comparison': { paramsTuple?: []; params?: {} }
    'privacy': { paramsTuple?: []; params?: {} }
    'terms': { paramsTuple?: []; params?: {} }
    'pro_pages.show': { paramsTuple?: []; params?: {} }
    'support_messages.create': { paramsTuple?: []; params?: {} }
    'sessions.create': { paramsTuple?: []; params?: {} }
    'accounts.create': { paramsTuple?: []; params?: {} }
    'sessions.show': { paramsTuple?: []; params?: {} }
    'social_auth.callback': { paramsTuple: [ParamValue]; params: {'provider': ParamValue} }
    'my_fonts.index': { paramsTuple?: []; params?: {} }
    'my_fonts.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'font_notices.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'zines.index': { paramsTuple?: []; params?: {} }
    'zines.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'zines.edit': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'zine_covers.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'zine_creations.show': { paramsTuple: [ParamValue]; params: {'key': ParamValue} }
    'zine_draft_assets.show': { paramsTuple: [ParamValue,ParamValue]; params: {'zine_id': ParamValue,'sha256': ParamValue} }
    'zine_draft_fonts.show': { paramsTuple: [ParamValue,ParamValue]; params: {'zine_id': ParamValue,'sha256': ParamValue} }
    'zine_publications.show': { paramsTuple: [ParamValue]; params: {'zine_id': ParamValue} }
    'published_zines.show': { paramsTuple: [ParamValue]; params: {'publicId': ParamValue} }
    'published_zine_assets.show': { paramsTuple: [ParamValue,ParamValue]; params: {'publicId': ParamValue,'sha256': ParamValue} }
    'published_zine_covers.show': { paramsTuple: [ParamValue]; params: {'publicId': ParamValue} }
    'published_zine_og_images': { paramsTuple: [ParamValue]; params: {'publicId': ParamValue} }
    'admin.index': { paramsTuple?: []; params?: {} }
    'admin_users.index': { paramsTuple?: []; params?: {} }
    'admin_zines.index': { paramsTuple?: []; params?: {} }
    'admin_zines.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'admin_zine_assets.show': { paramsTuple: [ParamValue,ParamValue]; params: {'zine_id': ParamValue,'sha256': ParamValue} }
    'admin_zine_fonts.show': { paramsTuple: [ParamValue,ParamValue]; params: {'zine_id': ParamValue,'sha256': ParamValue} }
    'admin_zine_publications.index': { paramsTuple?: []; params?: {} }
    'localized.home': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'localized.editor': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'localized.templates': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'localized.guide': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'localized.comparison': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'localized.privacy': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'localized.terms': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'localized.pro_pages.show': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'localized.support_messages.create': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'localized.zines.index': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'localized.zines.edit': { paramsTuple: [ParamValue,ParamValue]; params: {'locale': ParamValue,'id': ParamValue} }
    'localized.sessions.create': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'localized.accounts.create': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
  }
  POST: {
    'support_messages.store': { paramsTuple?: []; params?: {} }
    'social_auth.redirect': { paramsTuple: [ParamValue]; params: {'provider': ParamValue} }
    'my_fonts.store': { paramsTuple?: []; params?: {} }
    'zines.store': { paramsTuple?: []; params?: {} }
    'zine_duplicates.store': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'zine_assets.store': { paramsTuple?: []; params?: {} }
    'zine_font_uploads.store': { paramsTuple?: []; params?: {} }
    'zine_publications.store': { paramsTuple: [ParamValue]; params: {'zine_id': ParamValue} }
    'billing_checkouts.store': { paramsTuple?: []; params?: {} }
    'billing_portal_sessions.store': { paramsTuple?: []; params?: {} }
    'receive_polar_webhook': { paramsTuple?: []; params?: {} }
    'zine_moderations.store': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'localized.support_messages.store': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'localized.billing_checkouts.store': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
    'localized.billing_portal_sessions.store': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
  }
  DELETE: {
    'sessions.destroy': { paramsTuple?: []; params?: {} }
    'zines.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'zine_font_uploads.destroy': { paramsTuple: [ParamValue]; params: {'session': ParamValue} }
    'zine_upload_reservations.destroy': { paramsTuple: [ParamValue,ParamValue]; params: {'zine_id': ParamValue,'editor': ParamValue} }
    'zine_publications.destroy': { paramsTuple: [ParamValue]; params: {'zine_id': ParamValue} }
    'localized.sessions.destroy': { paramsTuple: [ParamValue]; params: {'locale': ParamValue} }
  }
  PUT: {
    'zines.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
  }
  PATCH: {
    'zines.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
  }
}
declare module '@adonisjs/core/types/http' {
  export interface RoutesList extends ScannedRoutes {}
}