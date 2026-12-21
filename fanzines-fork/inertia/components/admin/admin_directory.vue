<script setup lang="ts">
import { Link } from '@adonisjs/inertia/vue'
import AdminPage from '~/components/admin/admin_page.vue'
import { useI18n } from '~/composables/use_i18n'
import type { Paginated } from '~/types'

defineProps<{
  section: 'users' | 'catalog'
  title: string
  metadata: Paginated<unknown>['metadata']
  query: { q?: string; status?: string; userId?: number }
  empty: string
}>()
const { t } = useI18n()
</script>

<template>
  <AdminPage :section="section" :title="title">
    <div class="directory-head">
      <h1>
        {{ title }} <small>{{ metadata.total }}</small>
      </h1>
      <slot name="filters" />
    </div>
    <slot name="context" />
    <p v-if="metadata.currentPage > metadata.lastPage" class="directory-empty" role="status">
      {{ t('admin.pageMissing') }}
      <Link
        :route="section === 'users' ? 'admin_users.index' : 'admin_zines.index'"
        :qs="{ ...query, page: metadata.lastPage }"
        class="directory-reset"
      >
        {{ t('admin.lastPage') }}
      </Link>
    </p>
    <p v-else-if="!metadata.total" role="status" class="directory-empty">{{ empty }}</p>
    <slot v-else />
    <nav
      v-if="metadata.lastPage > 1 && metadata.currentPage <= metadata.lastPage"
      class="directory-pages"
      :aria-label="t('admin.pagination')"
    >
      <Link
        v-if="metadata.currentPage > 1"
        :route="section === 'users' ? 'admin_users.index' : 'admin_zines.index'"
        :qs="{ ...query, page: metadata.currentPage - 1 }"
      >
        {{ t('zines.pagination.previous') }}
      </Link>
      <span>{{
        t('zines.pagination.indicator', {
          current: metadata.currentPage,
          total: metadata.lastPage,
        })
      }}</span>
      <Link
        v-if="metadata.currentPage < metadata.lastPage"
        :route="section === 'users' ? 'admin_users.index' : 'admin_zines.index'"
        :qs="{ ...query, page: metadata.currentPage + 1 }"
      >
        {{ t('zines.pagination.next') }}
      </Link>
    </nav>
  </AdminPage>
</template>

<style>
.directory-head,
.directory-filters,
.directory-pages {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}
.directory-head {
  justify-content: space-between;
  margin-bottom: 24px;
  gap: 16px;
}
.directory h1 small {
  margin-left: 6px;
  color: var(--mc-muted);
  font-size: 19px;
  vertical-align: middle;
}
.directory-filters :is(input, select, button),
.directory-action,
.directory-pages a {
  border: 1px solid var(--mc-muted);
  background: var(--mc-bg);
  padding: 8px 12px;
  border-radius: 4px;
  min-height: 38px;
}
.directory-filters input {
  width: 290px;
  max-width: 100%;
}
.directory-filters input::placeholder {
  color: var(--mc-muted);
  opacity: 1;
}
.directory-filters button {
  background: var(--mc-ink);
  color: var(--mc-bg);
  font-weight: 600;
  cursor: pointer;
}
.directory-filters button:hover {
  background: var(--mc-mat);
}
.directory-filters button:disabled {
  opacity: 0.6;
  cursor: wait;
}
.directory-action {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-weight: 600;
}
.directory-action svg {
  width: 16px;
  height: 16px;
}
.directory-action:hover,
.directory-pages a:hover {
  background: var(--mc-surface);
}
.directory-empty,
.directory-pages {
  margin-top: 40px;
  text-align: center;
  justify-content: center;
}
.directory table {
  width: 100%;
  border-collapse: collapse;
  table-layout: fixed;
  text-align: left;
  overflow-wrap: anywhere;
}
.directory :is(td, th) {
  padding: 14px 8px;
  border-bottom: 1px solid var(--mc-line);
}
.directory th {
  color: var(--mc-muted);
  font-weight: 600;
}
.directory :is(th, td):last-child {
  text-align: right;
  width: 12%;
}
.directory tbody tr:hover {
  background: color-mix(in srgb, var(--mc-surface) 50%, transparent);
}
.directory td strong {
  display: block;
  font-size: 16px;
}
.directory td small {
  display: block;
  margin-top: 3px;
  color: var(--mc-muted);
  font-size: 13px;
}
.directory code {
  font: 12px var(--mc-font-mono);
  color: var(--mc-muted);
}
.directory-reset {
  text-decoration: underline;
  text-underline-offset: 3px;
}
.directory [role='alert'] {
  width: 100%;
  color: #b42318;
}

@media (max-width: 760px) {
  .directory-head {
    margin-bottom: 16px;
  }
  .directory-filters {
    width: 100%;
    gap: 8px;
  }
  .directory-filters :is(input, select, button),
  .directory-action {
    min-height: 44px;
  }
  .directory-filters input {
    width: 100%;
    font-size: 16px;
  }
  .directory-filters select {
    flex: 1;
    min-width: 0;
  }
  .directory thead {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
  .directory :is(table, tbody) {
    display: block;
  }
  .directory tr {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    gap: 8px;
    border-bottom: 1px solid var(--mc-line);
    padding-block: 16px;
  }
  .directory td,
  .directory td:last-child {
    grid-column: 1;
    width: auto;
    padding: 0;
    border: 0;
  }
  .directory td:last-child {
    grid-column: 2;
    grid-row: 1;
  }
  .directory td[data-label]::before {
    content: attr(data-label);
    margin-right: 6px;
    color: var(--mc-muted);
  }
}
</style>
