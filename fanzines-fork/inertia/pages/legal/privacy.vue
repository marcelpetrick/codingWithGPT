<script setup lang="ts">
import FanzinesLayout from '~/layouts/fanzines.vue'
import LegalPage from '~/components/legal/legal_page.vue'

defineOptions({ layout: FanzinesLayout })
</script>

<template>
  <LegalPage doc="privacy" />
</template>
