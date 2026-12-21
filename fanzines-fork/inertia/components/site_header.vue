<script setup lang="ts">
import { computed } from 'vue'
import { usePage } from '@inertiajs/vue3'
import { Form, Link } from '@adonisjs/inertia/vue'
import { useI18n } from '~/composables/use_i18n'
import { usePwa } from '~/composables/use_pwa'
import { useLocalizedRoute } from '~/composables/use_localized_route'
import LocalizedLink from '~/components/localized_link.vue'
import LocaleSwitch from '~/components/locale_switch.vue'
import DropdownMenu from '~/components/ui/dropdown_menu.vue'
import Icon from '~/components/ui/icon.vue'
import Guard from '~/utils/permissions.vue'

const props = withDefaults(
  defineProps<{
    active?:
      | 'home'
      | 'zines'
      | 'templates'
      | 'guide'
      | 'comparison'
      | 'pro'
      | 'support'
      | 'legal'
      | 'auth'
      | 'error'
      | 'admin'
      | 'moderation'
    compactHome?: boolean
    howHref?: string
    showNav?: boolean
    showAuth?: boolean
  }>(),
  {
    active: 'home',
    howHref: undefined,
    showNav: true,
    showAuth: true,
  }
)

const { t } = useI18n()
const { canInstall, promptInstall } = usePwa()
const { localizedForm } = useLocalizedRoute()
const page = usePage()
const showAccount = computed(() => props.showAuth && !!page.props.user)
const logout = computed(() => localizedForm('sessions.destroy'))
const showEditor = computed(() => !['home', 'templates', 'pro', 'zines'].includes(props.active))
</script>

<template>
  <header class="mc-header" :class="{ 'mc-home': active === 'home' }">
    <div class="mc-header-inner">
      <LocalizedLink to="home" class="mc-brand" :aria-label="t('app.homeLabel')">
        fanzines.app
      </LocalizedLink>

      <nav v-if="showNav" class="mc-nav" :aria-label="t('home.nav.label')">
        <template v-if="!compactHome">
          <LocalizedLink
            to="templates"
            class="mc-nav-link mc-wide"
            :class="{ 'is-active': active === 'templates' }"
            :aria-current="active === 'templates' ? 'page' : undefined"
          >
            {{ t('home.nav.templates') }}
          </LocalizedLink>

          <LocalizedLink
            to="guide"
            class="mc-nav-link mc-nav-guide mc-wide"
            :class="{ 'is-active': active === 'guide' }"
            :aria-current="active === 'guide' ? 'page' : undefined"
          >
            {{ t('home.nav.guide') }}
          </LocalizedLink>

          <LocalizedLink
            v-if="!showAccount"
            to="pro"
            class="mc-nav-link mc-wide"
            :class="{ 'is-active': active === 'pro' }"
            :aria-current="active === 'pro' ? 'page' : undefined"
          >
            {{ t('home.nav.pro') }}
          </LocalizedLink>

          <a v-if="howHref" class="mc-nav-link mc-nav-how" :href="howHref">
            {{ t('home.nav.how') }}
          </a>
        </template>

        <LocalizedLink
          v-if="showAccount"
          to="zines"
          class="mc-nav-link"
          :class="{ 'is-active': active === 'zines' }"
          :aria-current="active === 'zines' ? 'page' : undefined"
        >
          {{ t('zines.nav.myFanzines') }}
        </LocalizedLink>

        <template v-else>
          <LocaleSwitch v-if="!compactHome" class="mc-nav-lang" short />
          <LocalizedLink v-if="showAuth" to="login" class="mc-nav-link">
            {{ t('auth.nav.login') }}
          </LocalizedLink>
        </template>

        <DropdownMenu
          v-if="showAccount || compactHome"
          :key="compactHome ? 'menu' : 'account'"
          :menu-label="compactHome ? t('home.nav.menu') : t('auth.nav.account')"
        >
          <button
            v-if="compactHome"
            type="button"
            class="mc-nav-link mc-menu"
            :aria-label="t('home.nav.menu')"
          >
            <Icon name="i-lucide-menu" aria-hidden="true" />
          </button>
          <button v-else type="button" class="mc-nav-link mc-account">
            {{ t('auth.nav.account') }}
            <Icon name="i-lucide-chevron-down" class="mc-caret" aria-hidden="true" />
          </button>
          <template #menu="{ close }">
            <div class="mc-account-items">
              <template v-if="compactHome">
                <LocalizedLink
                  to="templates"
                  class="ui-dropdown-item"
                  role="menuitem"
                  @click="close"
                  >{{ t('home.nav.templates') }}</LocalizedLink
                >
                <LocalizedLink to="guide" class="ui-dropdown-item" role="menuitem" @click="close">{{
                  t('home.nav.guide')
                }}</LocalizedLink>
                <LocalizedLink
                  v-if="!showAccount"
                  to="pro"
                  class="ui-dropdown-item"
                  role="menuitem"
                  @click="close"
                  >{{ t('home.nav.pro') }}</LocalizedLink
                >
                <LocalizedLink
                  to="support"
                  class="ui-dropdown-item"
                  role="menuitem"
                  @click="close"
                  >{{ t('home.footer.support') }}</LocalizedLink
                >
                <button
                  v-if="canInstall"
                  type="button"
                  class="ui-dropdown-item"
                  role="menuitem"
                  @click="
                    () => {
                      close()
                      void promptInstall()
                    }
                  "
                >
                  {{ t('app.pwa.install') }}
                </button>
              </template>
              <template v-if="showAccount">
                <LocalizedLink
                  to="pro"
                  class="ui-dropdown-item"
                  role="menuitem"
                  :aria-current="active === 'pro' ? 'page' : undefined"
                  @click="close"
                >
                  {{ t('zines.quota.account') }}
                </LocalizedLink>
                <Guard for="admin.access">
                  <Link
                    route="admin.index"
                    class="ui-dropdown-item"
                    role="menuitem"
                    :aria-current="active === 'admin' ? 'page' : undefined"
                    @click="close"
                  >
                    {{ t('zines.nav.admin') }}
                  </Link>
                </Guard>
                <Guard for="admin.moderateZines">
                  <Link
                    route="admin_zine_publications.index"
                    class="ui-dropdown-item"
                    role="menuitem"
                    :aria-current="active === 'moderation' ? 'page' : undefined"
                    @click="close"
                  >
                    {{ t('zines.nav.moderation') }}
                  </Link>
                </Guard>
              </template>
              <LocaleSwitch variant="menu" @select="close" />

              <Form v-if="showAccount" v-slot="{ processing }" v-bind="logout">
                <button
                  type="submit"
                  class="ui-dropdown-item"
                  role="menuitem"
                  :disabled="processing"
                >
                  {{ t('auth.nav.logout') }}
                </button>
              </Form>
            </div>
          </template>
        </DropdownMenu>

        <LocalizedLink v-if="showEditor" to="editor" class="mc-nav-cta">
          {{ t('home.nav.editor') }}
        </LocalizedLink>
      </nav>

      <div v-else class="mc-nav">
        <LocaleSwitch class="mc-nav-lang" short />
      </div>
    </div>
  </header>
</template>

<style scoped>
.mc-header {
  position: relative;
  z-index: 20;
  border-bottom: 1px solid var(--mc-line);
  background: var(--mc-bg);
  color: var(--mc-ink);
  font-family: var(--mc-font-ui);
}

.mc-header-inner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0 24px;
  max-width: 1440px;
  min-height: 64px;
  margin-inline: auto;
  padding-inline: 48px;
}

.mc-brand {
  flex: none;
  color: var(--mc-ink);
  font-family: var(--mc-font-display);
  font-size: 20px;
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1;
}

.mc-brand:focus-visible,
.mc-nav-link:focus-visible,
.mc-nav-cta:focus-visible {
  outline: 2px solid var(--mc-accent);
  outline-offset: 3px;
  border-radius: 2px;
}

.mc-nav {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0 28px;
}

.mc-nav-link {
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--mc-ink);
  font-size: 15px;
  font-weight: 400;
  line-height: 1.2;
  cursor: pointer;
  transition: color 160ms ease;
}

.mc-nav-link:hover {
  color: var(--mc-accent);
}

.mc-nav-link.is-active {
  font-weight: 600;
}

.mc-account {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 44px;
}

.mc-caret {
  width: 14px;
  height: 14px;
}

.mc-account-items {
  width: min(212px, 100vw - 32px);
  max-height: calc(100dvh - 32px);
  overflow-y: auto;
  overscroll-behavior: contain;
}

.mc-account-items :deep(.ui-dropdown-item) {
  min-height: 44px;
}

.mc-account-items :deep(.ui-dropdown-item:focus-visible) {
  outline: 2px solid var(--mc-mat);
  outline-offset: -2px;
}

.mc-account-items form {
  border-top: 1px solid var(--mc-line);
}

.mc-nav-lang {
  color: var(--mc-muted);
  font-size: 14px;
  font-weight: 600;
}

.mc-nav-cta {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  padding: 9px 14px;
  border-radius: 4px;
  background: var(--mc-ink);
  color: #ffffff;
  font-size: 14px;
  font-weight: 600;
  line-height: 1.2;
  transition: background 160ms ease;
}

.mc-nav-cta:hover {
  background: var(--mc-mat);
}

@media (max-width: 1024px) {
  .mc-header-inner {
    padding-inline: 28px;
  }

  .mc-nav {
    column-gap: 20px;
  }
}

@media (max-width: 760px) {
  .mc-header-inner {
    min-height: 60px;
    padding-block: 6px;
    padding-inline: 14px;
    column-gap: 8px;
  }

  .mc-brand {
    display: inline-flex;
    min-height: 44px;
    align-items: center;
    font-size: 18px;
  }

  .mc-nav {
    column-gap: 8px;
  }

  .mc-nav-link {
    display: inline-flex;
    min-height: 44px;
    align-items: center;
    padding-inline: 4px;
    font-size: 14px;
  }

  .mc-nav-how {
    display: none;
  }

  .mc-nav-cta {
    min-height: 44px;
    padding: 10px 12px;
    font-size: 13px;
  }
}

@media (max-width: 520px) {
  nav.mc-nav {
    width: 100%;
    justify-content: space-between;
    column-gap: 0;
  }

  .mc-nav-cta {
    position: absolute;
    top: 6px;
    right: 14px;
  }
}
.mc-home .mc-header-inner {
  width: min(90%, 1296px);
  padding-inline: 0;
  min-height: 67px;
}
.mc-home .mc-brand {
  font-size: clamp(19px, 1.63vw, 23px);
  letter-spacing: -0.04em;
}
.mc-home .mc-nav {
  width: auto;
  column-gap: clamp(16px, 2.65vw, 38px);
}
.mc-menu {
  width: 44px;
  min-height: 44px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin-right: -10px;
}
.mc-menu svg {
  width: 24px;
  height: 24px;
}
@media (max-width: 760px), (max-width: 960px) and (max-height: 520px) {
  .mc-home .mc-header-inner {
    min-height: 57px;
    padding-block: 0;
  }
  .mc-home .mc-wide,
  .mc-home .mc-nav-lang {
    display: none;
  }
  .mc-home .mc-nav {
    column-gap: 10px;
  }
  .mc-home .mc-nav-link {
    font-size: 15px;
    padding-inline: 0;
    min-height: 44px;
  }
}
</style>
