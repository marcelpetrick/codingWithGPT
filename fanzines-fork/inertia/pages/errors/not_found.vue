<script setup lang="ts">
import FanzinesLayout from '~/layouts/fanzines.vue'
import ErrorView from '~/components/error_view.vue'

defineOptions({ layout: FanzinesLayout })
</script>

<template>
  <ErrorView kind="notFound" :status="404" />
</template>
