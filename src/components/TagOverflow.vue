<script setup lang="ts">
import { nextTick, onBeforeUnmount, reactive, ref, watch } from 'vue'

/** Chip “+N” con un popup que muestra las etiquetas que no caben en la card */
const props = defineProps<{ tags: string[]; active?: string[]; interactive?: boolean }>()
const emit = defineEmits<{ toggle: [tag: string] }>()

const chip = ref<HTMLElement | null>(null)
const pop = ref<HTMLElement | null>(null)
const open = ref(false)
const pos = reactive({ left: 0, top: 0, up: false })
let timer: ReturnType<typeof setTimeout> | undefined

function place() {
  const c = chip.value?.getBoundingClientRect()
  if (!c) return
  const p = pop.value?.getBoundingClientRect()
  const gap = 8
  const h = p?.height ?? 0
  const w = p?.width ?? 0
  const below = c.bottom + gap + h <= window.innerHeight - 8
  pos.up = !below
  pos.top = below ? c.bottom + gap : Math.max(8, c.top - gap - h)
  pos.left = Math.max(8, Math.min(c.left, window.innerWidth - w - 8))
}

function show() {
  clearTimeout(timer)
  if (open.value) return
  timer = setTimeout(async () => {
    place()
    open.value = true
    await nextTick()
    place() // ya con el tamaño real: puede voltearse hacia arriba o ajustarse al borde
  }, 90)
}
function hide() {
  clearTimeout(timer)
  timer = setTimeout(() => (open.value = false), 140)
}
function closeNow() {
  clearTimeout(timer)
  open.value = false
}

// Si la lista se desplaza, el popup se cierra (la card se mueve debajo)
watch(open, (o) => {
  if (o) document.addEventListener('scroll', closeNow, true)
  else document.removeEventListener('scroll', closeNow, true)
})
onBeforeUnmount(() => {
  clearTimeout(timer)
  document.removeEventListener('scroll', closeNow, true)
})
</script>

<template>
  <span
    ref="chip"
    role="button"
    tabindex="0"
    :aria-label="`${tags.length} etiquetas más`"
    class="inline-flex shrink-0 cursor-default select-none items-center rounded-md px-1.5 py-0.5 text-xs font-semibold transition-all duration-300 ease-spring hover:-translate-y-0.5"
    :class="open ? 'bg-indigo-50 text-indigo-700' : 'bg-gray-100 text-gray-500 hover:bg-indigo-50 hover:text-indigo-700'"
    @mouseenter="show"
    @mouseleave="hide"
    @focus="show"
    @blur="hide"
    @click.stop="open ? closeNow() : show()"
    @keydown.enter.stop.prevent="open ? closeNow() : show()"
  >
    +{{ tags.length }}
  </span>

  <Teleport to="body">
    <Transition :name="pos.up ? 'pop-up' : 'pop'">
      <div
        v-if="open"
        ref="pop"
        class="fixed z-[85] max-w-[260px] rounded-2xl border border-line bg-card p-3 shadow-pop"
        :class="pos.up ? 'origin-bottom-left' : 'origin-top-left'"
        :style="{ left: pos.left + 'px', top: pos.top + 'px' }"
        @mouseenter="show"
        @mouseleave="hide"
        @click.stop
      >
        <p class="mb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-gray-400">
          {{ tags.length }} {{ tags.length === 1 ? 'etiqueta más' : 'etiquetas más' }}
        </p>
        <div class="flex flex-wrap gap-1.5">
          <button
            v-for="t in tags"
            :key="t"
            type="button"
            class="rounded-md px-1.5 py-0.5 text-xs font-medium transition-all duration-300 ease-spring"
            :class="[
              active?.includes(t) ? 'bg-indigo-600 text-white' : 'bg-gray-100 text-gray-600',
              interactive ? 'cursor-pointer hover:-translate-y-0.5 hover:bg-indigo-50 hover:text-indigo-700' : 'cursor-default',
            ]"
            @click="interactive && emit('toggle', t)"
          >
            #{{ t }}
          </button>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
