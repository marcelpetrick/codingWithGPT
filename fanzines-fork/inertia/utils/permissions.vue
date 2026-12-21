<script setup lang="ts">
import { hasAccess } from '@adonisplus/permissions/client'
import { type PermissionKey } from '@generated/permissions'
import { usePage } from '@inertiajs/vue3'
import { computed } from 'vue'

const props = defineProps<{
  for: PermissionKey | PermissionKey[]
  match?: 'all'
}>()

const page = usePage()
const allowed = computed(() => hasAccess(page.props.userPermissions ?? [], props.for, props.match))
</script>

<template>
  <slot v-if="allowed" />
</template>
