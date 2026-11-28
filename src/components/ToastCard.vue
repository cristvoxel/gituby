<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import Icon from './Icon.vue'
import type { ToastItem } from '@/composables/useToast'

const props = defineProps<{ toast: ToastItem }>()
const emit = defineEmits<{ dismiss: [] }>()

/* Temporizador con pausa al pasar el cursor por encima.
   Con duration 0 (cargando) no hay temporizador: el aviso espera a que lo actualicen. */
const paused = ref(false)
let remaining = 0
let startedAt = 0
let timer: ReturnType<typeof setTimeout> | undefined

function start() {
  clearTimeout(timer)
  if (props.toast.duration <= 0) return
  startedAt = Date.now()
  timer = setTimeout(() => emit('dismiss'), remaining)
}
function arm() {
  remaining = props.toast.duration
  start()
}
function pause() {
  paused.value = true
  if (props.toast.duration <= 0) return
  clearTimeout(timer)
  remaining -= Date.now() - startedAt
}
function resume() {
  paused.value = false
  start()
}

onMounted(arm)
onBeforeUnmount(() => clearTimeout(timer))
// Si el aviso se actualiza (cargando → guardado), vuelve a contar desde cero
watch(() => props.toast, arm)

function act() {
  props.toast.onAction?.()
  emit('dismiss')
}

const percent = computed(() => (props.toast.progress === undefined ? null : Math.round(Math.min(1, Math.max(0, props.toast.progress)) * 100)))

const tones = {
  success: { icon: 'check', bg: 'bg-emerald-500' },
  info: { icon: 'copy', bg: 'bg-indigo-500' },
  error: { icon: 'alert', bg: 'bg-rose-500' },
  loading: { icon: 'loader', bg: 'bg-indigo-500' },
} as const
</script>

<template>
  <div
    class="pointer-events-auto relative flex items-center gap-3 overflow-hidden rounded-2xl bg-ink py-2.5 pl-3 pr-3 text-[14.5px] text-white shadow-pop dark:border dark:border-white/10"
    :class="toast.tone === 'error' ? 'animate-shake' : ''"
    role="status"
    @mouseenter="pause"
    @mouseleave="resume"
  >
    <span
      class="grid size-7 shrink-0 place-items-center rounded-full text-white transition-colors duration-300"
      :class="tones[toast.tone].bg"
    >
      <Icon
        :key="toast.tone"
        :name="tones[toast.tone].icon"
        :size="15"
        :stroke="2.6"
        :class="toast.tone === 'loading' ? 'animate-spin-fast' : 'animate-pop'"
      />
    </span>
    <span class="min-w-0 pr-1">
      <span class="block">
        {{ toast.message }}
        <strong v-if="toast.highlight" class="ml-0.5 font-semibold">{{ toast.highlight }}</strong>
      </span>
      <span v-if="toast.detail" class="mt-0.5 block text-[12.5px] leading-snug text-white/60">{{ toast.detail }}</span>
    </span>
    <span v-if="toast.tone === 'loading' && percent !== null" class="min-w-[2.6ch] text-right text-[13px] font-semibold tabular-nums text-indigo-300">
      {{ percent }}%
    </span>
    <button
      v-if="toast.actionLabel"
      type="button"
      class="focus-ring rounded-lg bg-white/10 px-3 py-1.5 font-medium text-indigo-300 transition hover:bg-white/15 hover:text-white active:scale-95"
      @click="act"
    >
      {{ toast.actionLabel }}
    </button>
    <span
      v-if="toast.tone === 'loading' && percent !== null"
      class="absolute bottom-0 left-0 h-[3px] rounded-r-full bg-indigo-300 transition-[width] duration-300 ease-out"
      :style="{ width: percent + '%' }"
    />
    <span
      v-else-if="toast.tone === 'loading'"
      class="absolute bottom-0 left-0 h-[2px] w-2/5 bg-indigo-300/70"
      style="animation: toast-loading 1.1s ease-in-out infinite"
    />
    <span
      v-else
      :key="toast.message"
      class="absolute inset-x-0 bottom-0 h-[2px] origin-left bg-white/25"
      :style="{ animation: `toast-progress ${toast.duration}ms linear forwards`, animationPlayState: paused ? 'paused' : 'running' }"
    />
  </div>
</template>
