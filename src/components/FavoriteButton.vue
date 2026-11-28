<script setup lang="ts">
import { ref } from 'vue'
import Icon from './Icon.vue'

const props = defineProps<{ active: boolean; size?: 'sm' | 'md' }>()
const emit = defineEmits<{ toggle: [] }>()

const burst = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined

function click() {
  if (!props.active) {
    burst.value = true
    clearTimeout(timer)
    timer = setTimeout(() => (burst.value = false), 750)
  }
  emit('toggle')
}
</script>

<template>
  <button
    type="button"
    :aria-label="active ? 'Quitar de favoritos' : 'Añadir a favoritos'"
    :aria-pressed="active"
    class="focus-ring relative grid size-8 place-items-center rounded-full bg-card/90 shadow-[0_1px_3px_rgb(0_0_0/0.12)] backdrop-blur transition-all duration-300 ease-spring hover:scale-110 hover:bg-card active:scale-85"
    @click.stop="click"
    @dblclick.stop
  >
    <Icon
      name="star"
      :size="16"
      :stroke="1.9"
      class="transition-colors duration-300"
      :class="[active ? 'fill-amber-400 text-amber-500' : 'text-gray-500', burst ? 'animate-pop' : '']"
    />
    <template v-if="burst">
      <span v-for="n in 6" :key="n" class="spark" :style="{ '--n': n }" />
    </template>
  </button>
</template>
