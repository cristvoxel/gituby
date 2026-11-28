<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import Icon from './Icon.vue'
import { normalizeText } from '@/lib/utils'

/** Contenido del desplegable “Etiquetas”: buscador + lista con scroll, pensado para cientos de etiquetas */
const props = defineProps<{ tags: { tag: string; count: number }[]; selected: string[] }>()
const emit = defineEmits<{ toggle: [tag: string]; clear: [] }>()

const query = ref('')
const input = ref<HTMLInputElement | null>(null)
onMounted(() => input.value?.focus({ preventScroll: true }))

const list = computed(() => {
  const q = normalizeText(query.value.replace(/^#/, ''))
  if (!q) {
    // Sin búsqueda: las seleccionadas primero, para verlas y quitarlas rápido
    const on = props.tags.filter((t) => props.selected.includes(t.tag))
    const off = props.tags.filter((t) => !props.selected.includes(t.tag))
    return [...on, ...off]
  }
  const hits = props.tags.filter((t) => normalizeText(t.tag).includes(q))
  // Las que empiezan por lo escrito van antes
  return [...hits.filter((t) => normalizeText(t.tag).startsWith(q)), ...hits.filter((t) => !normalizeText(t.tag).startsWith(q))]
})

function onEnter() {
  const first = list.value[0]
  if (first) emit('toggle', first.tag)
}
</script>

<template>
  <div class="flex flex-col">
    <!-- Buscador -->
    <label class="group flex h-9 cursor-text items-center gap-2 rounded-lg border border-transparent bg-surface px-2.5 transition-all duration-300 focus-within:border-indigo-300 focus-within:bg-card focus-within:shadow-[0_0_0_3px_rgb(99_102_241/0.12)]">
      <Icon name="search" :size="15" class="text-gray-400 transition-colors group-focus-within:text-indigo-500" />
      <input
        ref="input"
        v-model="query"
        type="text"
        spellcheck="false"
        placeholder="Buscar etiqueta…"
        class="h-full min-w-0 flex-1 bg-transparent text-[13.5px] outline-none placeholder:text-gray-400"
        @keydown.enter.prevent="onEnter"
      />
      <Transition name="fade">
        <button
          v-if="query"
          type="button"
          aria-label="Limpiar búsqueda"
          class="grid size-4 place-items-center rounded-full bg-gray-200 text-gray-500 transition hover:text-fg"
          @click="((query = ''), input?.focus())"
        >
          <Icon name="x" :size="10" :stroke="2.6" />
        </button>
      </Transition>
    </label>

    <!-- Lista -->
    <div class="mt-1.5 max-h-64 overflow-y-auto">
      <p v-if="!tags.length" class="px-3 py-6 text-center text-sm text-gray-400">Aún no hay etiquetas en esta vista</p>
      <p v-else-if="!list.length" class="px-3 py-6 text-center text-sm text-gray-400">Sin coincidencias para «{{ query }}»</p>
      <button
        v-for="t in list"
        :key="t.tag"
        type="button"
        class="group flex h-9 w-full items-center gap-3 rounded-lg px-2.5 text-sm transition-colors hover:bg-surface"
        @click="emit('toggle', t.tag)"
      >
        <span
          class="grid size-[18px] shrink-0 place-items-center rounded-[6px] border transition-all duration-300 ease-spring"
          :class="selected.includes(t.tag) ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-gray-300 bg-card group-hover:border-indigo-400'"
        >
          <Icon v-if="selected.includes(t.tag)" name="check" :size="12" :stroke="3" class="animate-pop" />
        </span>
        <span class="flex-1 truncate text-left text-gray-800">#{{ t.tag }}</span>
        <span class="text-xs text-gray-400">{{ t.count }}</span>
      </button>
    </div>

    <!-- Pie -->
    <div v-if="tags.length" class="mt-1.5 flex items-center justify-between border-t border-line px-2.5 pb-0.5 pt-2 text-xs text-gray-400">
      <span>{{ list.length }} de {{ tags.length }}</span>
      <button
        v-if="selected.length"
        type="button"
        class="font-medium text-indigo-600 transition hover:text-indigo-500"
        @click="emit('clear')"
      >
        Quitar {{ selected.length }} {{ selected.length === 1 ? 'selección' : 'selecciones' }}
      </button>
    </div>
  </div>
</template>
