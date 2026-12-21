<script setup lang="ts">
import { Head } from '@inertiajs/vue3'
import AdminNav from '~/components/admin/admin_nav.vue'
import SiteHeader from '~/components/site_header.vue'
import SiteFooter from '~/components/site_footer.vue'

defineProps<{ section: 'users' | 'catalog' | 'overview'; title: string }>()
</script>

<template>
  <Head :title="title">
    <meta name="robots" content="noindex, nofollow" />
  </Head>
  <div class="directory">
    <SiteHeader active="admin" />
    <main>
      <AdminNav :active="section" />
      <slot />
    </main>
    <SiteFooter />
  </div>
</template>

<style>
.directory {
  display: flex;
  flex-direction: column;
  min-height: 100dvh;
}
.directory main {
  width: 100%;
  max-width: 1120px;
  flex: 1;
  margin-inline: auto;
  padding: 16px 28px 64px;
  font-size: 14px;
}
.directory h1 {
  font: 700 28px/1.2 var(--mc-font-display);
}
.directory main :focus-visible {
  outline: 2px solid var(--mc-mat);
  outline-offset: 3px;
}
@media (max-width: 760px) {
  .directory main {
    padding: 6px 16px 36px;
  }
  .directory h1 {
    font-size: 25px;
  }
}
</style>
