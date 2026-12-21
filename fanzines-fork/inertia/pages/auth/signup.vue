<script setup lang="ts">
import FanzinesLayout from '~/layouts/fanzines.vue'
import AuthCard from '~/components/auth/auth_card.vue'

defineOptions({ layout: FanzinesLayout })
</script>

<template>
  <AuthCard mode="signup" />
</template>
