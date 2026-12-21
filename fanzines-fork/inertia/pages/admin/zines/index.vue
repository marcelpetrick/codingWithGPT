<script setup lang="ts">
import { ref } from 'vue'
import { Head } from '@inertiajs/vue3'
import { Form, Link, useRouter } from '@adonisjs/inertia/vue'
import type { Data } from '@generated/data'
import type { Paginated } from '~/types'
import FanzinesLayout from '~/layouts/fanzines.vue'
import AdminNav from '~/components/admin/admin_nav.vue'
import SiteHeader from '~/components/site_header.vue'
import SiteFooter from '~/components/site_footer.vue'
import Icon from '~/components/ui/icon.vue'
import { useI18n } from '~/composables/use_i18n'

defineOptions({ layout: FanzinesLayout })

const props = defineProps<{
  publications: Paginated<Data.ZinePublication.Variants['forModeration']>
  filters: {
    q: string
    status: 'all' | 'active' | 'taken_down'
  }
}>()

const { t } = useI18n()
const router = useRouter()

const search = ref(props.filters.q)
const statusFilter = ref(props.filters.status)
const reasons = ref<Record<number, string>>({})

function paginationQuery(targetPage: number): Record<string, string | number> {
  return {
    page: targetPage,
    ...(props.filters.q ? { q: props.filters.q } : {}),
    ...(props.filters.status !== 'all' ? { status: props.filters.status } : {}),
  }
}

function applyFilters() {
  router.get(
    { route: 'admin_zine_publications.index' },
    {
      ...(search.value.trim() ? { q: search.value.trim() } : {}),
      ...(statusFilter.value !== 'all' ? { status: statusFilter.value } : {}),
    },
    { preserveState: true, replace: true }
  )
}
</script>

<template>
  <Head :title="t('admin.zines.headTitle')">
    <meta name="robots" content="noindex, nofollow" />
  </Head>

  <div class="admin-page">
    <SiteHeader active="moderation" />

    <main class="admin-main">
      <AdminNav active="moderation" />
      <div class="admin-head">
        <div>
          <h1 class="admin-title">{{ t('admin.zines.title') }}</h1>
        </div>

        <form class="admin-filters" @submit.prevent="applyFilters">
          <input
            v-model="search"
            type="search"
            :placeholder="t('admin.zines.searchPlaceholder')"
            class="admin-input"
          />
          <select v-model="statusFilter" class="admin-select" @change="applyFilters">
            <option value="all">{{ t('admin.zines.filters.all') }}</option>
            <option value="active">{{ t('admin.zines.filters.active') }}</option>
            <option value="taken_down">{{ t('admin.zines.filters.takenDown') }}</option>
          </select>
          <button type="submit" class="admin-btn">{{ t('admin.zines.filters.apply') }}</button>
        </form>
      </div>

      <p v-if="publications.data.length === 0" class="admin-empty">
        {{ t('admin.zines.empty') }}
      </p>

      <div v-else class="admin-list">
        <article
          v-for="pub in publications.data"
          :key="pub.id"
          class="admin-row"
          :data-testid="`moderation-row-${pub.publicId}`"
        >
          <div class="admin-row-main">
            <div class="admin-row-head">
              <h2>{{ pub.title || t('zines.untitled') }}</h2>
              <span class="admin-badge" :class="`is-${pub.statusKind}`">
                {{ pub.statusLabel }}
              </span>
            </div>

            <p class="admin-meta">
              <code>/z/{{ pub.publicId }}</code>
              <span v-if="pub.author">· {{ pub.author.email }}</span>
              <span>· {{ pub.publishedAt.formatted }}</span>
            </p>

            <p v-if="pub.moderationReason" class="admin-reason">
              {{ pub.moderationReason }}
            </p>
          </div>

          <div class="admin-row-actions">
            <Link
              route="published_zines.show"
              :params="{ publicId: pub.publicId }"
              class="admin-link"
            >
              <Icon name="i-lucide-external-link" aria-hidden="true" />
              <span>{{ t('admin.zines.actions.inspect') }}</span>
            </Link>

            <Form
              v-if="!pub.isTakenDown"
              v-slot="{ processing }"
              route="zine_moderations.store"
              :params="{ id: pub.id }"
              method="post"
              :options="{ preserveScroll: true }"
              class="admin-action-form"
            >
              <input type="hidden" name="action" value="take_down" />
              <input
                v-model="reasons[pub.id]"
                type="text"
                name="reason"
                :placeholder="t('admin.zines.reasonPlaceholder')"
                class="admin-reason-input"
              />
              <button type="submit" class="admin-danger-btn" :disabled="processing">
                <Icon name="i-lucide-shield-alert" aria-hidden="true" />
                <span>{{ t('admin.zines.actions.takeDown') }}</span>
              </button>
            </Form>

            <Form
              v-else
              v-slot="{ processing }"
              route="zine_moderations.store"
              :params="{ id: pub.id }"
              method="post"
              :options="{ preserveScroll: true }"
              class="admin-action-form"
            >
              <input type="hidden" name="action" value="restore" />
              <button type="submit" class="admin-btn" :disabled="processing">
                <Icon name="i-lucide-shield-check" aria-hidden="true" />
                <span>{{ t('admin.zines.actions.restore') }}</span>
              </button>
            </Form>
          </div>
        </article>
      </div>

      <nav
        v-if="publications.metadata.lastPage > 1"
        class="admin-pagination"
        :aria-label="t('zines.pagination.label')"
      >
        <Link
          v-if="publications.metadata.currentPage > 1"
          route="admin_zine_publications.index"
          :qs="paginationQuery(publications.metadata.currentPage - 1)"
          class="admin-btn"
        >
          {{ t('zines.pagination.previous') }}
        </Link>
        <span class="admin-page-indicator">
          {{
            t('zines.pagination.indicator', {
              current: publications.metadata.currentPage,
              total: publications.metadata.lastPage,
            })
          }}
        </span>
        <Link
          v-if="publications.metadata.currentPage < publications.metadata.lastPage"
          route="admin_zine_publications.index"
          :qs="paginationQuery(publications.metadata.currentPage + 1)"
          class="admin-btn"
        >
          {{ t('zines.pagination.next') }}
        </Link>
      </nav>
    </main>

    <SiteFooter />
  </div>
</template>

<style scoped>
.admin-page {
  display: flex;
  min-height: 100dvh;
  flex-direction: column;
  background: var(--mc-bg);
}

.admin-main {
  width: 100%;
  max-width: 1120px;
  flex: 1;
  margin-inline: auto;
  padding: 16px 28px 64px;
}

.admin-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  padding-bottom: 20px;
  border-bottom: 1px solid var(--mc-line);
}

.admin-title {
  margin: 0;
  font-family: var(--mc-font-display);
  font-size: 28px;
}

.admin-filters {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.admin-input,
.admin-select,
.admin-reason-input {
  padding: 8px 10px;
  border: 1px solid var(--mc-line);
  border-radius: 4px;
  background: var(--mc-bg);
  font-size: 14px;
}

.admin-btn,
.admin-danger-btn,
.admin-link {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 8px 12px;
  border-radius: 4px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.admin-btn,
.admin-link {
  border: 1px solid var(--mc-line);
  background: var(--mc-bg);
  color: var(--mc-ink);
}

.admin-danger-btn {
  border: 1px solid #b42318;
  background: #b42318;
  color: #ffffff;
}

.admin-empty {
  margin: 48px 0;
  color: var(--mc-muted);
  text-align: center;
}

.admin-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-top: 20px;
}

.admin-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 16px;
  border: 1px solid var(--mc-line);
  border-radius: 6px;
}

.admin-row-head {
  display: flex;
  align-items: center;
  gap: 8px;
}

.admin-row-head h2 {
  margin: 0;
  font-size: 16px;
}

.admin-badge {
  padding: 2px 8px;
  border-radius: 999px;
  font-family: var(--mc-font-mono);
  font-size: 11px;
}

.admin-badge.is-live {
  background: #e3f4ec;
  color: #165c42;
}

.admin-badge.is-danger {
  background: #fef3f2;
  color: #b42318;
}

.admin-badge.is-draft {
  background: var(--mc-surface);
  color: var(--mc-muted);
}

.admin-pagination {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 14px;
  margin-top: 28px;
}

.admin-page-indicator {
  color: var(--mc-muted);
  font-family: var(--mc-font-mono);
  font-size: 13px;
}

.admin-meta {
  margin: 6px 0 0;
  color: var(--mc-muted);
  font-size: 13px;
}

.admin-reason {
  margin: 6px 0 0;
  color: #b42318;
  font-size: 13px;
}

.admin-row-actions,
.admin-action-form {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.admin-row-actions .iconify {
  width: 14px;
  height: 14px;
}
</style>
