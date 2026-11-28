<script setup lang="ts">
import Icon from './Icon.vue'

defineProps<{
  title: string
  text: string
  actionLabel?: string
  actionIcon?: string
}>()
defineEmits<{ action: [] }>()
</script>

<template>
  <div class="mx-auto flex max-w-md flex-col items-center px-6 py-16 text-center">
    <div class="relative mb-8 grid size-36 place-items-center">
      <span class="absolute inset-0 animate-float-slow rounded-[2rem] bg-gradient-to-br from-indigo-100 to-violet-100" />
      <span class="absolute -left-3 top-3 size-4 animate-twinkle rounded-full bg-amber-300" />
      <span class="absolute -right-2 bottom-6 size-3 animate-twinkle rounded-full bg-pink-300 [animation-delay:1s]" />
      <span class="absolute right-5 -top-3 size-2.5 animate-twinkle rounded-full bg-sky-300 [animation-delay:2s]" />
      <svg class="relative animate-float" width="68" height="68" viewBox="0 0 24 24" fill="none" stroke="#4f46e5" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
        <path d="M5 20v-8a7 7 0 0 1 14 0v8" />
        <path d="M9 20v-6a3 3 0 0 1 6 0v6" />
        <path d="M3 20h18" />
      </svg>
    </div>

    <h2 class="animate-fade-up text-2xl font-bold tracking-tight">{{ title }}</h2>
    <p class="mt-2 animate-fade-up text-[15px] leading-relaxed text-gray-500 [animation-delay:80ms]">{{ text }}</p>

    <button
      v-if="actionLabel"
      type="button"
      class="focus-ring group mt-7 flex h-11 animate-fade-up items-center gap-2 rounded-xl bg-indigo-600 px-5 text-sm font-medium text-white shadow-[0_8px_20px_-6px_rgb(79_70_229/0.55)] transition-all duration-300 ease-out-expo [animation-delay:160ms] hover:-translate-y-0.5 hover:bg-indigo-500 active:scale-95"
      @click="$emit('action')"
    >
      <Icon :name="actionIcon ?? 'plus'" :size="16" :stroke="2.2" class="transition-transform duration-500 ease-spring group-hover:rotate-90" />
      {{ actionLabel }}
    </button>
  </div>
</template>
