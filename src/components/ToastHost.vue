<script setup lang="ts">
import ToastCard from './ToastCard.vue'
import { useToast } from '@/composables/useToast'
import { useLibrary } from '@/stores/library'

const { items, dismiss } = useToast()
const { selected } = useLibrary()
</script>

<template>
  <!-- Se sube cuando la barra de selección está visible para no taparla -->
  <TransitionGroup
    name="toast"
    tag="div"
    class="pointer-events-none fixed inset-x-0 z-[70] flex flex-col items-center gap-2 transition-[bottom] duration-500 ease-out-expo"
    :class="selected.length ? 'bottom-24' : 'bottom-6'"
  >
    <ToastCard v-for="t in items" :key="t.id" :toast="t" @dismiss="dismiss(t.id)" />
  </TransitionGroup>
</template>
