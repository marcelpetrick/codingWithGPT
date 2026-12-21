/* eslint-disable prettier/prettier */
import type { routes } from './index.ts'

export interface ApiDefinition {
  health: typeof routes['health']
  showAgentCard: typeof routes['show_agent_card']
  showLlmIndex: typeof routes['show_llm_index']
  showPricing: typeof routes['show_pricing']
  home: typeof routes['home']
  editor: typeof routes['editor']
  templates: typeof routes['templates']
  guide: typeof routes['guide']
  comparison: typeof routes['comparison']
  privacy: typeof routes['privacy']
  terms: typeof routes['terms']
  proPages: {
    show: typeof routes['pro_pages.show']
  }
  supportMessages: {
    create: typeof routes['support_messages.create']
    store: typeof routes['support_messages.store']
  }
  sessions: {
    create: typeof routes['sessions.create']
    show: typeof routes['sessions.show']
    destroy: typeof routes['sessions.destroy']
  }
  accounts: {
    create: typeof routes['accounts.create']
  }
  socialAuth: {
    redirect: typeof routes['social_auth.redirect']
    callback: typeof routes['social_auth.callback']
  }
  myFonts: {
    index: typeof routes['my_fonts.index']
    store: typeof routes['my_fonts.store']
    show: typeof routes['my_fonts.show']
  }
  fontNotices: {
    show: typeof routes['font_notices.show']
  }
  zines: {
    index: typeof routes['zines.index']
    store: typeof routes['zines.store']
    show: typeof routes['zines.show']
    edit: typeof routes['zines.edit']
    update: typeof routes['zines.update']
    destroy: typeof routes['zines.destroy']
  }
  zineDuplicates: {
    store: typeof routes['zine_duplicates.store']
  }
  zineCovers: {
    show: typeof routes['zine_covers.show']
  }
  zineCreations: {
    show: typeof routes['zine_creations.show']
  }
  zineAssets: {
    store: typeof routes['zine_assets.store']
  }
  zineFontUploads: {
    store: typeof routes['zine_font_uploads.store']
    destroy: typeof routes['zine_font_uploads.destroy']
  }
  zineUploadReservations: {
    destroy: typeof routes['zine_upload_reservations.destroy']
  }
  zineDraftAssets: {
    show: typeof routes['zine_draft_assets.show']
  }
  zineDraftFonts: {
    show: typeof routes['zine_draft_fonts.show']
  }
  zinePublications: {
    show: typeof routes['zine_publications.show']
    store: typeof routes['zine_publications.store']
    destroy: typeof routes['zine_publications.destroy']
  }
  publishedZines: {
    show: typeof routes['published_zines.show']
  }
  publishedZineAssets: {
    show: typeof routes['published_zine_assets.show']
  }
  publishedZineCovers: {
    show: typeof routes['published_zine_covers.show']
  }
  publishedZineOgImages: typeof routes['published_zine_og_images']
  billingCheckouts: {
    store: typeof routes['billing_checkouts.store']
  }
  billingPortalSessions: {
    store: typeof routes['billing_portal_sessions.store']
  }
  receivePolarWebhook: typeof routes['receive_polar_webhook']
  admin: {
    index: typeof routes['admin.index']
  }
  adminUsers: {
    index: typeof routes['admin_users.index']
  }
  adminZines: {
    index: typeof routes['admin_zines.index']
    show: typeof routes['admin_zines.show']
  }
  adminZineAssets: {
    show: typeof routes['admin_zine_assets.show']
  }
  adminZineFonts: {
    show: typeof routes['admin_zine_fonts.show']
  }
  adminZinePublications: {
    index: typeof routes['admin_zine_publications.index']
  }
  zineModerations: {
    store: typeof routes['zine_moderations.store']
  }
  localized: {
    home: typeof routes['localized.home']
    editor: typeof routes['localized.editor']
    templates: typeof routes['localized.templates']
    guide: typeof routes['localized.guide']
    comparison: typeof routes['localized.comparison']
    privacy: typeof routes['localized.privacy']
    terms: typeof routes['localized.terms']
    proPages: {
      show: typeof routes['localized.pro_pages.show']
    }
    supportMessages: {
      create: typeof routes['localized.support_messages.create']
      store: typeof routes['localized.support_messages.store']
    }
    zines: {
      index: typeof routes['localized.zines.index']
      edit: typeof routes['localized.zines.edit']
    }
    billingCheckouts: {
      store: typeof routes['localized.billing_checkouts.store']
    }
    billingPortalSessions: {
      store: typeof routes['localized.billing_portal_sessions.store']
    }
    sessions: {
      create: typeof routes['localized.sessions.create']
      destroy: typeof routes['localized.sessions.destroy']
    }
    accounts: {
      create: typeof routes['localized.accounts.create']
    }
  }
}
