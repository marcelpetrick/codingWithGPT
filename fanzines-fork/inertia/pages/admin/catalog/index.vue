<script setup lang="ts">
import { Form, Link } from '@adonisjs/inertia/vue'
import type { Data } from '@generated/data'
import type { Paginated } from '~/types'
import FanzinesLayout from '~/layouts/fanzines.vue'
import AdminDirectory from '~/components/admin/admin_directory.vue'
import { zineStatusLabels } from '~/components/admin/zine_status_labels'
import Icon from '~/components/ui/icon.vue'
import { useI18n } from '~/composables/use_i18n'

defineOptions({ layout: FanzinesLayout, inheritAttrs: false })
type AdminZine = Data.Zine.Variants['forAdmin']
defineProps<{
  zines: Paginated<AdminZine>
  owner: Data.User.Variants['forCatalog'] | null
  filters: { q: string; status: AdminZine['status'] | 'all' }
}>()

const { t } = useI18n()
</script>

<template>
  <AdminDirectory
    section="catalog"
    :title="owner ? t('zines.quota.fanzines') : t('admin.catalog.title')"
    :metadata="zines.metadata"
    :query="{ ...filters, userId: owner?.id }"
    :empty="t('admin.catalog.empty')"
  >
    <template #filters>
      <Form
        v-slot="{ processing, errors, clearErrors }"
        route="admin_zines.index"
        class="directory-filters"
        error-bag="catalog"
        :options="{ preserveScroll: true, preserveState: 'errors' }"
      >
        <input v-if="owner" type="hidden" name="userId" :value="owner.id" />
        <input
          type="search"
          name="q"
          :default-value.camel="filters.q"
          :placeholder="t('admin.catalog.search')"
          :aria-label="t('admin.catalog.search')"
          :aria-invalid="Object.hasOwn(errors, 'q')"
          @input="clearErrors()"
        />
        <select name="status" :aria-label="t('admin.catalog.status')">
          <option value="all" :selected="filters.status === 'all'">
            {{ t('admin.zines.filters.all') }}
          </option>
          <option
            v-for="(label, value) in zineStatusLabels"
            :key="value"
            :value="value"
            :selected="filters.status === value"
          >
            {{ t(label) }}
          </option>
        </select>
        <button type="submit" :disabled="processing" :aria-busy="processing">
          {{ t('admin.search') }}<span v-if="processing" aria-hidden="true">…</span>
        </button>
        <Link
          v-if="filters.q || filters.status !== 'all'"
          route="admin_zines.index"
          :qs="{ userId: owner?.id }"
          class="directory-reset"
          >{{ t('admin.clear') }}</Link
        >
        <p v-for="message in errors" :key="message" role="alert">{{ message }}</p>
      </Form>
    </template>
    <template #context>
      <p v-if="owner" class="owner">
        <strong>{{ owner.fullName || owner.email }}</strong>
        <span v-if="owner.fullName">{{ owner.email }}</span>
        <Link route="admin_zines.index" class="directory-reset">{{
          t('admin.catalog.title')
        }}</Link>
      </p>
      <p v-if="zines.data.length" class="storage-note">{{ t('admin.catalog.storageNote') }}</p>
    </template>
    <table class="catalog" :aria-label="t('zines.quota.fanzines')">
      <thead>
        <tr>
          <th scope="col">{{ t('admin.catalog.zine') }}</th>
          <th v-if="!owner" scope="col" class="user">{{ t('admin.users.account') }}</th>
          <th scope="col" class="state">{{ t('admin.catalog.status') }}</th>
          <th scope="col" class="images">{{ t('admin.catalog.images') }}</th>
          <th scope="col" class="size">{{ t('admin.catalog.size') }}</th>
          <th scope="col">{{ t('admin.catalog.updated') }}</th>
          <th scope="col">
            <span class="sr-only">{{ t('admin.view') }}</span>
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="zine in zines.data" :key="zine.id">
          <td>
            <strong>{{ zine.title }}</strong><code>#{{ zine.id }}</code>
          </td>
          <td v-if="!owner">
            <Link
              v-if="zine.owner"
              route="admin_zines.index"
              :qs="{ userId: zine.owner.id }"
              v-bind="{ rel: 'noreferrer' }"
              class="owner-link"
            >
              <strong v-if="zine.owner.fullName">{{ zine.owner.fullName }}</strong>
              {{ zine.owner.email }}
            </Link>
          </td>
          <td>
            <span class="status" :class="zine.status">{{ t(zineStatusLabels[zine.status]) }}</span>
            <small v-if="zine.hasUnpublishedChanges">{{
              t('zines.status.unpublishedChanges')
            }}</small>
          </td>
          <td :data-label="t('admin.catalog.images')" class="images">
            {{ zine.imageCount.formatted }} ({{ zine.imageBytes.formatted }})
          </td>
          <td :data-label="t('admin.catalog.size')" class="size">
            {{ zine.totalBytes.formatted }}
          </td>
          <td :data-label="t('admin.catalog.updated')">
            <time :datetime="zine.updated.raw ?? undefined">{{ zine.updated.formatted }}</time>
          </td>
          <td>
            <Link
              route="admin_zines.show"
              :params="{ id: zine.id }"
              v-bind="{ rel: 'noreferrer' }"
              class="directory-action"
            >
              <Icon name="i-lucide-eye" aria-hidden="true" />
              <span aria-hidden="true">{{ t('admin.view') }}</span>
              <span class="sr-only">{{ t('admin.catalog.view', { title: zine.title }) }}</span>
            </Link>
          </td>
        </tr>
      </tbody>
    </table>
  </AdminDirectory>
</template>

<style scoped>
.storage-note {
  color: var(--mc-muted);
  line-height: 1.5;
  margin-bottom: 12px;
}
.images,
.size {
  font-variant-numeric: tabular-nums;
}
@media (min-width: 761px) {
  .catalog .user {
    width: 20%;
  }
  .catalog .images,
  .catalog .size {
    width: 13%;
    text-align: right;
  }
  .catalog .size {
    padding-right: 18px;
  }
  .catalog th:last-child {
    width: 98px;
  }
}
@media (min-width: 761px) and (max-width: 940px) {
  .catalog :is(th, td) {
    padding-inline: 5px;
  }
  .catalog .state {
    width: 112px;
  }
  .catalog th:last-child {
    width: 86px;
  }
}
.owner {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 8px 14px;
  overflow-wrap: anywhere;
  margin-bottom: 16px;
}
.owner-link:hover {
  text-decoration: underline;
}
.status {
  display: inline-block;
  background: var(--mc-surface);
  font-size: 13px;
  font-weight: 500;
  border-radius: 6px;
  padding: 4px 8px;
}
.status.active {
  background: #e3f4ec;
  color: #165c42;
}
.status.taken_down {
  background: #fef3f2;
  color: #b42318;
}
</style>
