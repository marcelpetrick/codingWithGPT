<script setup lang="ts">
import { Link } from '@adonisjs/inertia/vue'
import { useI18n } from '~/composables/use_i18n'
import Guard from '~/utils/permissions.vue'

defineProps<{ active: 'overview' | 'catalog' | 'users' | 'moderation' }>()
const { t } = useI18n()
</script>

<template>
  <nav class="admin-nav" :aria-label="t('admin.zines.kicker')">
    <Guard for="admin.access">
      <Link route="admin.index" :aria-current="active === 'overview' ? 'page' : undefined">
        {{ t('admin.overview.title') }}
      </Link>
      <Link route="admin_zines.index" :aria-current="active === 'catalog' ? 'page' : undefined">
        {{ t('zines.quota.fanzines') }}
      </Link>
      <Link route="admin_users.index" :aria-current="active === 'users' ? 'page' : undefined">
        {{ t('admin.users.title') }}
      </Link>
    </Guard>
    <Guard for="admin.moderateZines">
      <Link
        route="admin_zine_publications.index"
        :aria-current="active === 'moderation' ? 'page' : undefined"
      >
        {{ t('zines.nav.moderation') }}
      </Link>
    </Guard>
  </nav>
</template>

<style scoped>
.admin-nav {
  display: flex;
  flex-wrap: wrap;
  gap: 0 clamp(14px, 3vw, 32px);
  border-bottom: 1px solid var(--mc-line);
  margin-bottom: 32px;
  font-size: 15px;
}
.admin-nav a {
  padding: 14px 0;
  border-bottom: 2px solid transparent;
}
.admin-nav a[aria-current],
.admin-nav a:hover {
  border-color: var(--mc-mat);
}
.admin-nav a[aria-current] {
  font-weight: 700;
}
@media (max-width: 600px) {
  .admin-nav {
    font-size: 14px;
    margin-bottom: 20px;
    column-gap: clamp(10px, 4vw - 3px, 16px);
  }
}
</style>
