<script setup lang="ts">
const model = defineModel<boolean>({ default: false })
</script>

<template>
  <button
    type="button"
    role="switch"
    :aria-checked="model"
    class="focus-ring relative h-6 w-[42px] shrink-0 rounded-full transition-colors duration-300"
    :class="model ? 'bg-indigo-600' : 'bg-gray-200 hover:bg-gray-300'"
    @click="model = !model"
  >
    <span
      class="absolute left-0.5 top-0.5 size-5 rounded-full bg-white shadow-[0_1px_3px_rgb(0_0_0/0.25)] transition-transform duration-300 ease-spring"
      :class="model ? 'translate-x-[18px]' : 'translate-x-0'"
    />
  </button>
</template>
