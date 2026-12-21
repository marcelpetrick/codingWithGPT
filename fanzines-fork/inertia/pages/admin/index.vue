<script setup lang="ts">
import { Link } from '@adonisjs/inertia/vue'
import { Deferred, router } from '@inertiajs/vue3'
import type { Data } from '@generated/data'
import FanzinesLayout from '~/layouts/fanzines.vue'
import AdminPage from '~/components/admin/admin_page.vue'
import { zineStatusLabels } from '~/components/admin/zine_status_labels'
import Icon from '~/components/ui/icon.vue'
import { useI18n } from '~/composables/use_i18n'

defineOptions({ layout: FanzinesLayout, inheritAttrs: false })
defineProps<{ stats: Data.AdminOverview; guestActivity?: Data.GuestActivity | null }>()
const { t } = useI18n()
</script>

<template>
  <AdminPage section="overview" :title="t('admin.overview.title')">
    <h1>{{ t('admin.overview.title') }}</h1>
    <dl>
      <div>
        <dt>
          <Link route="admin_users.index">
            {{ t('admin.users.title') }}
            <Icon name="i-lucide-arrow-right" aria-hidden="true" />
          </Link>
        </dt>
        <dd>{{ stats.users.formatted }}</dd>
      </div>
      <div>
        <dt>
          <Link route="admin_zines.index">
            {{ t('zines.quota.fanzines') }}
            <Icon name="i-lucide-arrow-right" aria-hidden="true" />
          </Link>
        </dt>
        <dd>{{ stats.zines.formatted }}</dd>
      </div>
      <div>
        <dt>{{ t('admin.catalog.images') }}</dt>
        <dd>{{ stats.images.formatted }}</dd>
      </div>
      <div>
        <dt>{{ t('zines.quota.storage') }}</dt>
        <dd>{{ stats.imageBytes.formatted }}</dd>
      </div>
    </dl>
    <p>{{ t('admin.overview.storageNote') }}</p>

    <h2>{{ t('admin.overview.byStatus') }}</h2>
    <ul>
      <li v-for="(label, status) in zineStatusLabels" :key="status">
        <Link route="admin_zines.index" :qs="{ status }">
          <span>{{ t(label) }}</span>
          <span class="track" aria-hidden="true">
            <span
              :style="{
                width: (stats.statuses[status].raw / (stats.zines.raw || 1)) * 100 + '%',
              }"
            />
          </span>
          <strong>{{ stats.statuses[status].formatted }}</strong>
          <Icon name="i-lucide-chevron-right" aria-hidden="true" />
        </Link>
      </li>
    </ul>

    <section aria-labelledby="guest-activity">
      <header>
        <h2 id="guest-activity">{{ t('admin.guest.title') }}</h2>
        <time v-if="guestActivity" :datetime="guestActivity.updated.raw ?? undefined">
          {{ t('admin.guest.updated', { time: guestActivity.updated.formatted }) }}
        </time>
      </header>
      <Deferred data="guestActivity">
        <template #fallback>
          <p role="status">{{ t('admin.guest.loading') }}</p>
        </template>
        <template #rescue="{ reloading }">
          <p role="status">
            {{ t('admin.guest.unavailable') }}
            <button
              type="button"
              :disabled="reloading"
              @click="router.reload({ only: ['guestActivity'] })"
            >
              {{ t(reloading ? 'admin.guest.loading' : 'admin.guest.retry') }}
            </button>
          </p>
        </template>
        <p v-if="!guestActivity">{{ t('admin.guest.unconfigured') }}</p>
        <template v-else>
          <dl>
            <div>
              <dt>{{ t('admin.guest.sessions') }}</dt>
              <dd>{{ guestActivity.sessions.formatted }}</dd>
            </div>
            <div>
              <dt>{{ t('admin.guest.edited') }}</dt>
              <dd>{{ guestActivity.edited.formatted }}</dd>
            </div>
            <div>
              <dt>{{ t('admin.guest.imported') }}</dt>
              <dd>{{ guestActivity.imported.formatted }}</dd>
            </div>
            <div>
              <dt>{{ t('admin.guest.exports') }}</dt>
              <dd>{{ guestActivity.exports.formatted }}</dd>
            </div>
            <div>
              <dt>{{ t('admin.guest.medianImages') }}</dt>
              <dd>{{ guestActivity.medianImages?.formatted ?? '—' }}</dd>
            </div>
            <div>
              <dt>{{ t('admin.guest.medianSize') }}</dt>
              <dd>{{ guestActivity.medianBytes?.formatted ?? '—' }}</dd>
            </div>
          </dl>
          <p>{{ t('admin.guest.note') }}</p>
        </template>
      </Deferred>
    </section>
  </AdminPage>
</template>

<style scoped>
dl,
ul {
  font-variant-numeric: tabular-nums;
}
h2,
dd {
  font-family: var(--mc-font-display);
  font-weight: 700;
}
dl {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  align-items: end;
  gap: 20px;
  padding-block: 24px;
  border-bottom: 1px solid var(--mc-line);
}
dt {
  font-weight: 600;
  color: var(--mc-muted);
}
dt a {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--mc-mat);
}
dt a:hover,
li a:hover span:first-child {
  text-decoration: underline;
}
:is(dt, li) :deep(svg) {
  width: 16px;
  height: 16px;
}
dd {
  font-size: clamp(24px, 3.5vw, 40px);
  margin-top: 6px;
  overflow-wrap: anywhere;
}
p {
  margin-top: 12px;
  line-height: 1.5;
  color: var(--mc-muted);
}
h2 {
  margin: 40px 0 12px;
  font-size: 20px;
}
li a {
  display: grid;
  grid-template-columns: 12em 1fr minmax(3em, auto) 16px;
  align-items: center;
  gap: 16px;
  padding-block: 16px;
  border-bottom: 1px solid var(--mc-line);
}
li a:hover {
  background: var(--mc-surface);
}
.track {
  background: var(--mc-line);
}
.track span {
  display: block;
  background: var(--mc-mat);
  height: 8px;
}
strong {
  text-align: right;
}
section header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 6px 16px;
  margin-top: 40px;
}
section h2 {
  margin: 0;
}
time {
  color: var(--mc-muted);
  font-size: 13px;
}
section dl {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}
section dd {
  font-size: clamp(24px, 3vw, 32px);
}
section button {
  color: var(--mc-mat);
  text-decoration: underline;
  cursor: pointer;
  margin-inline-start: 6px;
}
@media (max-width: 760px) {
  dl,
  section dl {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  li a {
    grid-template-columns: minmax(0, 1fr) auto 16px;
    gap: 8px;
  }
  .track {
    grid-area: 2 / 1 / 3 / -1;
  }
}
</style>
