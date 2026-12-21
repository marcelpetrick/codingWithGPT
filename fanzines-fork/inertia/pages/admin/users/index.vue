<script setup lang="ts">
import { Form, Link } from '@adonisjs/inertia/vue'
import type { Data } from '@generated/data'
import type { Paginated } from '~/types'
import FanzinesLayout from '~/layouts/fanzines.vue'
import AdminDirectory from '~/components/admin/admin_directory.vue'
import QuotaMeter from '~/components/zine/quota_meter.vue'
import Icon from '~/components/ui/icon.vue'
import { useI18n } from '~/composables/use_i18n'

defineOptions({ layout: FanzinesLayout, inheritAttrs: false })
defineProps<{ users: Paginated<Data.User.Variants['forAdmin']>; q: string }>()
const { t } = useI18n()
</script>

<template>
  <AdminDirectory
    section="users"
    :title="t('admin.users.title')"
    :metadata="users.metadata"
    :query="{ q }"
    :empty="t('admin.users.empty')"
  >
    <template #filters>
      <Form
        v-slot="{ processing, errors, clearErrors }"
        route="admin_users.index"
        error-bag="users"
        class="directory-filters"
        :options="{ preserveScroll: true, preserveState: 'errors' }"
      >
        <input
          type="search"
          name="q"
          :default-value.camel="q"
          :placeholder="t('admin.users.search')"
          :aria-label="t('admin.users.search')"
          :aria-invalid="Object.hasOwn(errors, 'q')"
          @input="clearErrors()"
        />
        <button type="submit" :disabled="processing" :aria-busy="processing">
          {{ t('admin.search') }}<span v-if="processing" aria-hidden="true">…</span>
        </button>
        <Link v-if="q" route="admin_users.index" class="directory-reset">{{
          t('admin.clear')
        }}</Link>
        <p v-for="message in errors" :key="message" role="alert">{{ message }}</p>
      </Form>
    </template>
    <table class="user-directory" :aria-label="t('admin.users.title')">
      <thead>
        <tr>
          <th scope="col">{{ t('admin.users.account') }}</th>
          <th scope="col">{{ t('admin.users.plan') }}</th>
          <th scope="col">{{ t('admin.users.joined') }}</th>
          <th scope="col">{{ t('zines.quota.fanzines') }}</th>
          <th scope="col">{{ t('zines.quota.storage') }}</th>
          <th scope="col">
            <span class="sr-only">{{ t('admin.users.viewZines') }}</span>
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="user in users.data" :key="user.id">
          <td>
            <strong>{{ user.fullName || user.email }}</strong>
            <small
              ><code>#{{ user.id }}</code>
              <template v-if="user.fullName"> · {{ user.email }}</template></small
            >
          </td>
          <td :data-label="t('admin.users.plan')">
            {{ t(user.isPro ? 'billing.plans.pro' : 'billing.plans.free') }}
          </td>
          <td :data-label="t('admin.users.joined')">
            <time :datetime="user.joined.raw ?? undefined">{{ user.joined.formatted }}</time>
          </td>
          <td :data-label="t('zines.quota.fanzines')">{{ user.zineCount.formatted }}</td>
          <td class="user-quota">
            <QuotaMeter :used="user.usedBytes" :max="user.maxBytes" in-table />
          </td>
          <td>
            <Link
              route="admin_zines.index"
              :qs="{ userId: user.id }"
              v-bind="{ rel: 'noreferrer' }"
              class="directory-action"
            >
              <Icon name="i-lucide-book-open" aria-hidden="true" />
              <span aria-hidden="true">{{ t('admin.users.viewZines') }}</span>
              <span class="sr-only">{{ t('admin.users.view', { email: user.email }) }}</span>
            </Link>
          </td>
        </tr>
      </tbody>
    </table>
  </AdminDirectory>
</template>

<style scoped>
.user-directory th:first-child {
  width: 29%;
}
.user-directory th:nth-child(2) {
  width: 9%;
}
.user-directory th:nth-child(5) {
  width: 18%;
}
.user-directory th:last-child {
  width: 20%;
}

@media (max-width: 760px) {
  .user-directory td:first-child,
  .user-directory .user-quota {
    grid-column: 1 / -1;
  }
  .user-directory td:last-child {
    grid-row: 2 / 4;
  }
}
</style>
