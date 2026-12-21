<script setup lang="ts">
import FanzinesLayout from '~/layouts/fanzines.vue'
import ErrorView from '~/components/error_view.vue'

defineOptions({ layout: FanzinesLayout })

const props = withDefaults(defineProps<{ status?: number }>(), { status: 500 })
</script>

<template>
  <ErrorView kind="generic" :status="props.status" />
</template>
