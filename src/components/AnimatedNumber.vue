<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'

const props = defineProps<{ value: number }>()

const shown = ref(props.value)
let raf = 0

watch(
  () => props.value,
  (to) => {
    cancelAnimationFrame(raf)
    const from = shown.value
    if (from === to) return
    const start = performance.now()
    const duration = 520
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration)
      const eased = 1 - Math.pow(1 - t, 4)
      shown.value = Math.round(from + (to - from) * eased)
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
  },
)

onBeforeUnmount(() => cancelAnimationFrame(raf))
</script>

<template>
  <span class="tabular-nums">{{ shown }}</span>
</template>
