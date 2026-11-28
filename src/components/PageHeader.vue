<script setup lang="ts">
import { computed, ref } from 'vue'
import Icon from './Icon.vue'
import Dropdown from './Dropdown.vue'
import Switch from './Switch.vue'
import AnimatedNumber from './AnimatedNumber.vue'
import TagFilterList from './TagFilterList.vue'
import { useLibrary } from '@/stores/library'
import type { DateRange, SortKey } from '@/types'

const {
  heading,
  nav,
  counts,
  collections,
  visible,
  hasQuery,
  allTags,
  tagFilter,
  toggleTag,
  onlyFavorites,
  dateRange,
  activeFilterCount,
  resetFilters,
  sort,
} = useLibrary()

const scopeTotal = computed(() => {
  const n = nav.value
  if (n === 'favorites') return counts.value.favorites
  if (n === 'unsorted') return counts.value.unsorted
  if (n === 'broken') return counts.value.broken
  if (n.startsWith('col:')) return counts.value.byCollection[n.slice(4)] ?? 0
  return counts.value.all
})

function clearTags() {
  tagFilter.value = []
}

const RANGES: { key: DateRange; label: string }[] = [
  { key: 'any', label: 'Siempre' },
  { key: '7d', label: '7 días' },
  { key: '30d', label: '30 días' },
]

const SORTS: { key: SortKey; label: string }[] = [
  { key: 'recent', label: 'Más recientes' },
  { key: 'oldest', label: 'Más antiguos' },
  { key: 'az', label: 'Nombre A–Z' },
  { key: 'za', label: 'Nombre Z–A' },
  { key: 'opened', label: 'Abiertos hace poco' },
]
const sortLabel = computed(() => SORTS.find((s) => s.key === sort.value)?.label ?? '')

/* Acordeón dentro del panel: solo una sección abierta a la vez para que no crezca de más */
type Section = 'sort' | 'tags'
const section = ref<Section | null>(null)
const tagsMounted = ref(false) // se monta al abrir por primera vez (enfoca el buscador) y se conserva para animar el cierre
function toggleSection(s: Section) {
  section.value = section.value === s ? null : s
  if (section.value === 'tags') tagsMounted.value = true
}
</script>

<template>
  <section class="flex items-end justify-between gap-6 pb-6 pt-2">
    <div class="relative min-w-0">
      <Transition name="title-swap">
        <h1 :key="heading" class="truncate text-[34px] font-bold leading-tight tracking-tight">{{ heading }}</h1>
      </Transition>

      <p class="mt-1 text-[15px] text-gray-500">
        <template v-if="hasQuery">
          <AnimatedNumber :value="visible.length" /> de <AnimatedNumber :value="scopeTotal" />
          {{ scopeTotal === 1 ? 'repositorio' : 'repositorios' }}
        </template>
        <template v-else-if="nav === 'all'">
          <AnimatedNumber :value="counts.all" /> {{ counts.all === 1 ? 'repositorio' : 'repositorios' }} en
          <AnimatedNumber :value="collections.length" /> {{ collections.length === 1 ? 'colección' : 'colecciones' }}
          · guardado en tu equipo
        </template>
        <template v-else>
          <AnimatedNumber :value="scopeTotal" /> {{ scopeTotal === 1 ? 'repositorio' : 'repositorios' }}
        </template>
      </p>
    </div>

    <!-- Filtros sobrantes, alineados a la derecha del título -->
    <div class="flex shrink-0 items-center gap-2.5 pb-1">
      <Transition name="fade">
        <button
          v-if="activeFilterCount > 0 || hasQuery"
          type="button"
          class="focus-ring flex h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-gray-500 transition hover:bg-gray-100 hover:text-fg active:scale-95"
          @click="resetFilters"
        >
          <Icon name="reset" :size="15" />
          Limpiar
        </button>
      </Transition>

      <!-- Filtros: orden, etiquetas, favoritos y fecha en un solo panel -->
      <Dropdown align="right" panel-class="w-[340px] p-3">
        <template #trigger="{ toggle, open }">
          <button
            type="button"
            class="focus-ring flex h-10 items-center gap-2 rounded-xl border bg-card px-3.5 text-sm font-medium transition-all duration-300 active:scale-[0.97]"
            :class="open || activeFilterCount ? 'border-indigo-300 text-indigo-700 shadow-[0_0_0_4px_rgb(99_102_241/0.08)]' : 'border-line text-gray-700 hover:border-gray-300'"
            @click="toggle"
          >
            <Icon name="sliders" :size="16" />
            Filtros
            <span v-if="activeFilterCount" class="grid size-5 animate-pop place-items-center rounded-full bg-indigo-600 text-[11px] font-semibold text-white">{{ activeFilterCount }}</span>
          </button>
        </template>

        <!-- Ordenar por -->
        <div>
          <button
            type="button"
            class="focus-ring flex h-11 w-full items-center gap-3 rounded-xl px-2.5 text-left transition-colors hover:bg-surface"
            :aria-expanded="section === 'sort'"
            @click="toggleSection('sort')"
          >
            <Icon name="sort" :size="17" class="text-gray-500" />
            <span class="flex-1 text-sm font-medium">Ordenar por</span>
            <span class="text-[13px] text-gray-500">{{ sortLabel }}</span>
            <Icon name="chevron-down" :size="15" class="text-gray-400 transition-transform duration-300 ease-spring" :class="section === 'sort' ? 'rotate-180' : ''" />
          </button>
          <div class="grid transition-[grid-template-rows] duration-300 ease-out-expo" :class="section === 'sort' ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'">
            <div class="min-h-0 overflow-hidden" :inert="section === 'sort' ? undefined : true">
              <div class="pb-1 pt-0.5">
                <button
                  v-for="o in SORTS"
                  :key="o.key"
                  type="button"
                  class="flex h-9 w-full items-center justify-between rounded-xl px-3 text-sm transition-colors hover:bg-surface"
                  :class="sort === o.key ? 'font-medium text-indigo-600' : 'text-gray-700'"
                  @click="((sort = o.key), (section = null))"
                >
                  {{ o.label }}
                  <Icon v-if="sort === o.key" name="check" :size="15" :stroke="2.4" class="animate-pop" />
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- Etiquetas -->
        <div>
          <button
            type="button"
            class="focus-ring flex h-11 w-full items-center gap-3 rounded-xl px-2.5 text-left transition-colors hover:bg-surface"
            :aria-expanded="section === 'tags'"
            @click="toggleSection('tags')"
          >
            <Icon name="tag" :size="17" class="text-gray-500" />
            <span class="flex-1 text-sm font-medium">Etiquetas</span>
            <span v-if="tagFilter.length" class="grid size-5 animate-pop place-items-center rounded-full bg-indigo-600 text-[11px] font-semibold text-white">{{ tagFilter.length }}</span>
            <Icon name="chevron-down" :size="15" class="text-gray-400 transition-transform duration-300 ease-spring" :class="section === 'tags' ? 'rotate-180' : ''" />
          </button>
          <div class="grid transition-[grid-template-rows] duration-300 ease-out-expo" :class="section === 'tags' ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'">
            <div class="min-h-0 overflow-hidden" :inert="section === 'tags' ? undefined : true">
              <div class="px-0.5 pb-1 pt-0.5">
                <TagFilterList v-if="tagsMounted" :tags="allTags" :selected="tagFilter" @toggle="toggleTag" @clear="clearTags" />
              </div>
            </div>
          </div>
        </div>

        <div class="mt-2 flex items-center justify-between border-t border-line px-1 pt-3">
          <div>
            <p class="text-sm font-medium">Solo favoritos</p>
            <p class="text-xs text-gray-400">Muestra las cards con estrella</p>
          </div>
          <Switch v-model="onlyFavorites" />
        </div>

        <div class="mt-3 border-t border-line px-1 pt-3">
          <p class="mb-2 text-sm font-medium">Guardados en</p>
          <div class="relative grid grid-cols-3 rounded-xl bg-surface p-1">
            <span
              class="absolute inset-y-1 left-1 w-[calc((100%-0.5rem)/3)] rounded-lg bg-card shadow-card transition-transform duration-500 ease-spring"
              :style="{ transform: `translateX(${RANGES.findIndex((r) => r.key === dateRange) * 100}%)` }"
            />
            <button
              v-for="r in RANGES"
              :key="r.key"
              type="button"
              class="relative h-8 rounded-lg text-[13px] font-medium transition-colors"
              :class="dateRange === r.key ? 'text-fg' : 'text-gray-500 hover:text-fg'"
              @click="dateRange = r.key"
            >
              {{ r.label }}
            </button>
          </div>
        </div>
      </Dropdown>
    </div>
  </section>
</template>
