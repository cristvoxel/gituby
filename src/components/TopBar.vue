<script setup lang="ts">
import { ref, watch } from 'vue'
import Icon from './Icon.vue'
import { useLibrary } from '@/stores/library'
import { openSettings, searchFocusTick, sidebarCollapsed, toggleSidebar } from '@/stores/ui'
import { isMac } from '@/lib/utils'
import { useTheme } from '@/composables/useTheme'
import { useSync } from '@/composables/useSync'

defineProps<{ elevated?: boolean }>()

const { search, view } = useLibrary()
const { theme, toggle: toggleTheme } = useTheme()
const { syncing, toggle: toggleSync } = useSync()
const input = ref<HTMLInputElement | null>(null)
const focused = ref(false)

watch(searchFocusTick, () => {
  input.value?.focus()
  input.value?.select()
})

function clear() {
  search.value = ''
  input.value?.focus()
}
function onEsc() {
  if (search.value) search.value = ''
  else input.value?.blur()
}
</script>

<template>
  <header
    class="relative z-20 flex items-center gap-4 bg-card/90 px-10 pb-3 pt-5 backdrop-blur transition-shadow duration-300"
    :class="elevated ? 'shadow-[0_8px_16px_-12px_rgb(16_18_30/0.25)]' : ''"
  >
    <!-- Minimizar / expandir el aside -->
    <button
      type="button"
      :aria-label="sidebarCollapsed ? 'Expandir barra lateral' : 'Minimizar barra lateral'"
      :aria-pressed="sidebarCollapsed"
      :title="`${sidebarCollapsed ? 'Expandir' : 'Minimizar'} barra lateral (${isMac ? '⌘' : 'Ctrl'} B)`"
      class="focus-ring group grid size-10 shrink-0 place-items-center rounded-xl border border-line bg-card text-gray-600 transition-all duration-300 ease-out-expo hover:border-gray-300 hover:text-fg active:scale-90"
      @click="toggleSidebar"
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
        <rect x="3" y="4" width="18" height="16" rx="3.5" />
        <path d="M9.5 4v16" />
        <!-- panel lateral: se vacía al minimizar -->
        <rect
          x="4"
          y="5"
          width="5"
          height="14"
          rx="2"
          fill="currentColor"
          stroke="none"
          class="transition-transform duration-500 ease-spring"
          :class="sidebarCollapsed ? 'opacity-0' : 'opacity-25'"
          :style="{ transformBox: 'fill-box', transformOrigin: 'left center', transform: sidebarCollapsed ? 'scaleX(0)' : 'scaleX(1)' }"
        />
      </svg>
    </button>

    <!-- Buscador -->
    <label
      class="group relative flex h-10 max-w-[460px] flex-1 cursor-text items-center gap-2.5 rounded-xl border bg-card px-3.5 transition-all duration-300 ease-out-expo"
      :class="focused ? 'border-indigo-400 shadow-[0_0_0_4px_rgb(99_102_241/0.12)]' : 'border-line hover:border-gray-300'"
    >
      <Icon
        name="search"
        :size="16"
        class="transition-all duration-300 ease-spring"
        :class="focused ? 'scale-110 text-indigo-600' : 'text-gray-400'"
      />
      <input
        ref="input"
        v-model="search"
        type="text"
        spellcheck="false"
        placeholder="Buscar por nombre, etiqueta o lenguaje…"
        class="h-full min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-gray-400"
        @focus="focused = true"
        @blur="focused = false"
        @keydown.esc="onEsc"
      />
      <Transition name="fade" mode="out-in">
        <button
          v-if="search"
          key="clear"
          type="button"
          aria-label="Limpiar búsqueda"
          class="grid size-5 place-items-center rounded-full bg-gray-100 text-gray-500 transition hover:bg-gray-200 hover:text-fg active:scale-90"
          @click.prevent="clear"
        >
          <Icon name="x" :size="12" :stroke="2.2" />
        </button>
        <kbd
          v-else
          key="kbd"
          class="rounded-md border border-line bg-surface px-1.5 py-0.5 font-sans text-[11px] font-medium text-gray-400"
        >
          {{ isMac ? '⌘ K' : 'Ctrl K' }}
        </kbd>
      </Transition>
    </label>

    <div class="ml-auto flex items-center gap-2.5">
      <!-- Tema claro / oscuro -->
      <button
        type="button"
        :aria-label="theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'"
        :title="theme === 'dark' ? 'Modo claro' : 'Modo oscuro'"
        class="focus-ring group relative grid size-10 place-items-center overflow-hidden rounded-xl border border-line bg-card text-gray-600 transition-all duration-300 ease-out-expo hover:border-gray-300 hover:text-fg active:scale-90"
        @click="toggleTheme"
      >
        <Icon
          name="sun"
          :size="16"
          class="absolute transition-all duration-500 ease-spring group-hover:rotate-45"
          :class="theme === 'dark' ? 'rotate-0 scale-100 opacity-100' : '-rotate-90 scale-0 opacity-0'"
        />
        <Icon
          name="moon"
          :size="16"
          class="absolute transition-all duration-500 ease-spring group-hover:-rotate-12"
          :class="theme === 'dark' ? 'rotate-90 scale-0 opacity-0' : 'rotate-0 scale-100 opacity-100'"
        />
      </button>

      <!-- Vista: cuadrícula / lista -->
      <div class="relative flex h-10 items-center rounded-xl border border-line bg-surface p-1">
        <span
          class="absolute left-1 top-1 size-8 rounded-lg bg-card shadow-card transition-transform duration-500 ease-spring"
          :style="{ transform: view === 'grid' ? 'translateX(0)' : 'translateX(100%)' }"
        />
        <button
          type="button"
          aria-label="Vista en cuadrícula"
          class="focus-ring relative grid size-8 place-items-center rounded-lg transition-colors"
          :class="view === 'grid' ? 'text-fg' : 'text-gray-400 hover:text-gray-600'"
          @click="view = 'grid'"
        >
          <Icon name="grid" :size="16" />
        </button>
        <button
          type="button"
          aria-label="Vista en lista"
          class="focus-ring relative grid size-8 place-items-center rounded-lg transition-colors"
          :class="view === 'list' ? 'text-fg' : 'text-gray-400 hover:text-gray-600'"
          @click="view = 'list'"
        >
          <Icon name="list" :size="16" />
        </button>
      </div>

      <!-- Sincronizar: comprueba que cada enlace siga existiendo (clic otra vez para cancelar) -->
      <button
        type="button"
        :aria-label="syncing ? 'Cancelar sincronización' : 'Sincronizar repositorios'"
        :aria-busy="syncing"
        :title="syncing ? 'Cancelar sincronización' : 'Sincronizar: comprobar que los enlaces sigan existiendo'"
        class="focus-ring group grid size-10 place-items-center rounded-xl border bg-card transition-all duration-300 ease-out-expo hover:text-fg active:scale-90"
        :class="syncing ? 'border-indigo-300 text-indigo-600' : 'border-line text-gray-600 hover:border-gray-300'"
        @click="toggleSync"
      >
        <Icon
          name="refresh"
          :size="18"
          class="will-change-transform"
          :class="syncing ? 'animate-spin-fast' : 'group-hover:animate-half-spin'"
        />
      </button>

      <!-- Configuración -->
      <button
        type="button"
        aria-label="Configuración"
        title="Configuración"
        class="focus-ring group grid size-10 place-items-center rounded-xl border border-line bg-card text-gray-600 transition-all duration-300 ease-out-expo hover:border-gray-300 hover:text-fg active:scale-90"
        @click="openSettings"
      >
        <Icon name="settings" :size="17" class="transition-transform duration-700 ease-spring group-hover:rotate-90" />
      </button>

    </div>
  </header>
</template>
